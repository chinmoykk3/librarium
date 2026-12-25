const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");
const { calculateBillableLateDays } = require("../../utils/datePolicy");
const { recordAudit } = require("../../services/auditService");

const LIBRARIAN_WAIVER_CAP_PAISE = 50000; // ₹500.00
const DEFAULT_FINE_PER_DAY_PAISE = 500;
const DEFAULT_MAX_FINE_CAP_PAISE = 50000;

const formatRupees = (paise) =>
  `INR ${(Number(paise || 0) / 100).toFixed(2)}`;

const toIsoDateString = (value) => {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

const writeAudit = async (conn, actor, details) => {
  await recordAudit(
    {
      actorUserId: actor?.id ?? null,
      actorRole: actor?.role ?? null,
      ipAddress: actor?.ip ?? null,
      requestId: actor?.requestId ?? null,
      ...details,
    },
    conn,
  );
};

const syncBorrowingFinePaidFlag = async (conn, borrowingId) => {
  if (!borrowingId) return;
  const [[row]] = await conn.query(
    `
    SELECT COUNT(*) AS open_count
    FROM fines
    WHERE borrowing_id = ? AND status IN ('PENDING', 'PARTIAL')
    `,
    [borrowingId],
  );
  if (Number(row?.open_count || 0) === 0) {
    await conn.query("UPDATE borrowings SET fine_paid = 1 WHERE id = ?", [
      borrowingId,
    ]);
  }
};

const generateSequentialReceiptNo = async (conn) => {
  const year = new Date().getUTCFullYear();
  const prefix = `RCP-${year}-`;
  const [rows] = await conn.query(
    `
    SELECT receipt_no
    FROM payments
    WHERE receipt_no LIKE ?
    ORDER BY id DESC
    LIMIT 1
    FOR UPDATE
    `,
    [`${prefix}%`],
  );

  let nextSeq = 1;
  if (rows.length > 0 && typeof rows[0].receipt_no === "string") {
    const suffix = rows[0].receipt_no.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isInteger(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(6, "0")}`;
};

const buildPdfBuffer = (renderFn) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    renderFn(doc);
    doc.end();
  });

/**
 * Pure read-only fines ledger + live unpaid overdue estimates (zero DB mutations).
 */
exports.listFines = async ({
  page = 1,
  limit = 20,
  status,
  member_id,
  fine_type,
} = {}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;

  const where = [];
  const params = [];

  if (status) {
    const normalized = String(status).trim().toUpperCase();
    if (normalized === "UNPAID") {
      where.push("f.status IN ('PENDING', 'PARTIAL')");
    } else if (normalized !== "ALL") {
      where.push("f.status = ?");
      params.push(normalized);
    }
  }

  if (member_id) {
    where.push("f.member_id = ?");
    params.push(Number(member_id));
  }

  if (fine_type) {
    where.push("f.fine_type = ?");
    params.push(String(fine_type).trim().toUpperCase());
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [[countRow]] = await db.query(
    `SELECT COUNT(*) AS total FROM fines f ${whereSql}`,
    params,
  );

  const [rows] = await db.query(
    `
    SELECT
      f.*,
      GREATEST(f.assessed_paise - f.paid_paise - f.waived_paise, 0) AS remaining_paise,
      m.full_name,
      m.member_code,
      m.email AS member_email,
      b.issue_date,
      b.due_date,
      b.return_date,
      b.status AS borrowing_status,
      b.copy_id,
      bk.title,
      (
        SELECT pa.payment_id
        FROM payment_allocations pa
        WHERE pa.fine_id = f.id
        ORDER BY pa.payment_id DESC
        LIMIT 1
      ) AS latest_payment_id
    FROM fines f
    JOIN members m ON m.id = f.member_id
    LEFT JOIN borrowings b ON b.id = f.borrowing_id
    LEFT JOIN books bk ON bk.id = b.book_id
    ${whereSql}
    ORDER BY
      FIELD(f.status, 'PENDING', 'PARTIAL', 'PAID', 'WAIVED'),
      f.id DESC
    LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  // Compute live unpaid overdue estimates for active borrowings without mutating DB
  const activeWhere = [
    "b.status IN ('Issued', 'ISSUED', 'OVERDUE')",
    "b.due_date < CURDATE()",
    "NOT EXISTS (SELECT 1 FROM fines f2 WHERE f2.borrowing_id = b.id AND f2.fine_type = 'LATE_RETURN')",
  ];
  const activeParams = [];
  if (member_id) {
    activeWhere.push("b.member_id = ?");
    activeParams.push(Number(member_id));
  }

  const [overdueActive] = await db.query(
    `
    SELECT
      b.id AS borrowing_id,
      b.member_id,
      b.book_id,
      b.copy_id,
      b.branch_id,
      b.issue_date,
      b.due_date,
      b.fine_rate_snapshot_paise,
      bk.title,
      m.full_name,
      m.member_code,
      m.home_branch_id,
      mt.grace_days,
      mt.fine_per_day_paise,
      mt.max_fine_cap_paise
    FROM borrowings b
    JOIN books bk ON bk.id = b.book_id
    JOIN members m ON m.id = b.member_id
    LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
    WHERE ${activeWhere.join(" AND ")}
    ORDER BY b.due_date ASC
    `,
    activeParams,
  );

  const [holidayRows] = await db.query(
    "SELECT branch_id, DATE_FORMAT(holiday_date, '%Y-%m-%d') AS holiday_date FROM holidays",
  );
  const globalHolidays = [];
  const branchHolidaysMap = new Map();
  for (const h of holidayRows) {
    const iso = toIsoDateString(h.holiday_date);
    if (!iso) continue;
    if (h.branch_id === null || h.branch_id === undefined) {
      globalHolidays.push(iso);
    } else {
      const key = Number(h.branch_id);
      if (!branchHolidaysMap.has(key)) branchHolidaysMap.set(key, []);
      branchHolidaysMap.get(key).push(iso);
    }
  }

  const today = new Date();
  const liveOverdueEstimates = overdueActive
    .map((row) => {
      const branchId = Number(row.branch_id || row.home_branch_id || 1);
      const holidays = [
        ...globalHolidays,
        ...(branchHolidaysMap.get(branchId) || []),
      ];
      const graceDays = Number(row.grace_days ?? 0);
      const billableDays = Number(
        calculateBillableLateDays(row.due_date, today, graceDays, holidays) || 0,
      );
      const ratePaise = Number(
        row.fine_rate_snapshot_paise ??
          row.fine_per_day_paise ??
          DEFAULT_FINE_PER_DAY_PAISE,
      );
      const capPaise = Number(
        row.max_fine_cap_paise ?? DEFAULT_MAX_FINE_CAP_PAISE,
      );
      const rawPaise = billableDays * ratePaise;
      const estimatedPaise =
        capPaise > 0 ? Math.min(rawPaise, capPaise) : rawPaise;

      return {
        borrowing_id: row.borrowing_id,
        member_id: row.member_id,
        member_code: row.member_code,
        full_name: row.full_name,
        book_id: row.book_id,
        title: row.title,
        issue_date: toIsoDateString(row.issue_date),
        due_date: toIsoDateString(row.due_date),
        late_days: billableDays,
        rate_paise: ratePaise,
        estimated_paise: estimatedPaise,
        status: "ESTIMATED_ACCRUING",
      };
    })
    .filter((est) => est.estimated_paise > 0);

  const [[summaryRow]] = await db.query(
    `
    SELECT
      COALESCE(SUM(f.assessed_paise), 0) AS total_assessed_paise,
      COALESCE(SUM(f.paid_paise), 0) AS total_paid_paise,
      COALESCE(SUM(f.waived_paise), 0) AS total_waived_paise,
      COALESCE(SUM(GREATEST(f.assessed_paise - f.paid_paise - f.waived_paise, 0)), 0) AS total_outstanding_paise
    FROM fines f
    ${whereSql}
    `,
    params,
  );

  const estimatedAccruingPaise = liveOverdueEstimates.reduce(
    (sum, item) => sum + item.estimated_paise,
    0,
  );

  const total = Number(countRow?.total || 0);
  return {
    fines: rows,
    live_overdue_estimates: liveOverdueEstimates,
    summary: {
      total_assessed_paise: Number(summaryRow?.total_assessed_paise || 0),
      total_paid_paise: Number(summaryRow?.total_paid_paise || 0),
      total_waived_paise: Number(summaryRow?.total_waived_paise || 0),
      total_outstanding_paise: Number(summaryRow?.total_outstanding_paise || 0),
      estimated_accruing_paise: estimatedAccruingPaise,
    },
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Waive part or all of a fine's remaining balance, enforcing role waiver caps.
 */
exports.waiveFine = async (fineId, payload, actor) => {
  const reason =
    typeof payload?.reason === "string" ? payload.reason.trim() : "";
  if (!reason) {
    throw new AppError("Waiver reason is required", 400, {
      code: "WAIVER_REASON_REQUIRED",
    });
  }

  const role = String(actor?.role || "").toUpperCase();
  const isUnlimited = role === "SUPER_ADMIN" || role === "ADMIN";
  const isLibrarian = role === "LIBRARIAN";

  if (!isUnlimited && !isLibrarian) {
    throw new AppError("Insufficient permissions to waive fines", 403, {
      code: "WAIVER_FORBIDDEN",
    });
  }

  return db.withTransaction(async (conn) => {
    const [[fine]] = await conn.query(
      "SELECT * FROM fines WHERE id = ? FOR UPDATE",
      [Number(fineId)],
    );

    if (!fine) {
      throw new AppError("Fine record not found", 404, {
        code: "FINE_NOT_FOUND",
      });
    }

    const remaining =
      Number(fine.assessed_paise) -
      Number(fine.paid_paise) -
      Number(fine.waived_paise);

    if (remaining <= 0 || ["PAID", "WAIVED"].includes(fine.status)) {
      throw new AppError("Fine has already been settled or waived", 409, {
        code: "FINE_ALREADY_SETTLED",
      });
    }

    const requestedAmount =
      payload?.amount_paise !== undefined && payload?.amount_paise !== null
        ? Number(payload.amount_paise)
        : remaining;

    if (
      !Number.isInteger(requestedAmount) ||
      requestedAmount <= 0 ||
      requestedAmount > remaining
    ) {
      throw new AppError(
        `Waiver amount must be between 1 and ${remaining} paise`,
        400,
        { code: "INVALID_WAIVER_AMOUNT" },
      );
    }

    if (isLibrarian && requestedAmount > LIBRARIAN_WAIVER_CAP_PAISE) {
      throw new AppError(
        `Librarian waiver cap is ${LIBRARIAN_WAIVER_CAP_PAISE} paise (₹500). Super Admin approval required.`,
        403,
        { code: "WAIVER_CAP_EXCEEDED" },
      );
    }

    const newWaived = Number(fine.waived_paise) + requestedAmount;
    const newRemaining =
      Number(fine.assessed_paise) - Number(fine.paid_paise) - newWaived;
    const newStatus =
      newRemaining === 0
        ? "WAIVED"
        : Number(fine.paid_paise) > 0
          ? "PARTIAL"
          : "PENDING";

    await conn.query(
      `
      UPDATE fines
      SET
        waived_paise = ?,
        status = ?,
        waived_by_user_id = ?,
        waiver_reason = ?,
        finalized_at = COALESCE(finalized_at, NOW())
      WHERE id = ?
      `,
      [newWaived, newStatus, actor?.id || null, reason, fine.id],
    );

    if (newRemaining === 0) {
      await syncBorrowingFinePaidFlag(conn, fine.borrowing_id);
    }

    await writeAudit(conn, actor, {
      action: "FINE_WAIVED",
      entityType: "fines",
      entityId: String(fine.id),
      before: {
        waived_paise: fine.waived_paise,
        status: fine.status,
      },
      after: {
        waived_paise: newWaived,
        waived_delta_paise: requestedAmount,
        status: newStatus,
        reason,
      },
    });

    return {
      id: fine.id,
      member_id: fine.member_id,
      borrowing_id: fine.borrowing_id,
      assessed_paise: Number(fine.assessed_paise),
      paid_paise: Number(fine.paid_paise),
      waived_paise: newWaived,
      remaining_paise: newRemaining,
      status: newStatus,
      waiver_reason: reason,
    };
  });
};

/**
 * Collect payment across one or more fines, creating a sequential receipt and payment allocations.
 */
exports.collectPayment = async (payload, actor) => {
  const { fine_ids, method, amount_paise } = payload || {};
  const uniqueFineIds = [...new Set((fine_ids || []).map((id) => Number(id)))];

  if (uniqueFineIds.length === 0) {
    throw new AppError("At least one fine_id is required", 400, {
      code: "FINE_IDS_REQUIRED",
    });
  }

  return db.withTransaction(async (conn) => {
    const placeholders = uniqueFineIds.map(() => "?").join(", ");
    const [lockedFines] = await conn.query(
      `
      SELECT *
      FROM fines
      WHERE id IN (${placeholders})
      ORDER BY id ASC
      FOR UPDATE
      `,
      uniqueFineIds,
    );

    if (lockedFines.length !== uniqueFineIds.length) {
      throw new AppError("One or more requested fines were not found", 404, {
        code: "FINE_NOT_FOUND",
      });
    }

    const memberIds = new Set(lockedFines.map((f) => Number(f.member_id)));
    if (memberIds.size > 1) {
      throw new AppError(
        "All fines in a single payment must belong to the same member",
        400,
        { code: "MIXED_MEMBER_FINES" },
      );
    }

    const memberId = Number(lockedFines[0].member_id);
    const fineMap = new Map(lockedFines.map((f) => [Number(f.id), f]));
    const orderedFines = uniqueFineIds.map((id) => fineMap.get(id));

    const totalRemaining = orderedFines.reduce(
      (sum, f) =>
        sum +
        Math.max(
          0,
          Number(f.assessed_paise) -
            Number(f.paid_paise) -
            Number(f.waived_paise),
        ),
      0,
    );

    if (totalRemaining <= 0) {
      throw new AppError("Selected fines have no remaining unpaid balance", 409, {
        code: "NO_OUTSTANDING_BALANCE",
      });
    }

    const paymentAmount =
      amount_paise !== undefined && amount_paise !== null
        ? Number(amount_paise)
        : totalRemaining;

    if (
      !Number.isInteger(paymentAmount) ||
      paymentAmount <= 0 ||
      paymentAmount > totalRemaining
    ) {
      throw new AppError(
        `Payment amount must be between 1 and ${totalRemaining} paise`,
        400,
        { code: "INVALID_PAYMENT_AMOUNT" },
      );
    }

    const receiptNo = await generateSequentialReceiptNo(conn);

    const [paymentRes] = await conn.query(
      `
      INSERT INTO payments (
        receipt_no,
        member_id,
        amount_paise,
        currency,
        method,
        status,
        collected_by_user_id,
        paid_at
      ) VALUES (?, ?, ?, 'INR', ?, 'SUCCEEDED', ?, NOW())
      `,
      [receiptNo, memberId, paymentAmount, method, actor?.id || null],
    );

    const paymentId = paymentRes.insertId;
    let unallocated = paymentAmount;
    const allocations = [];
    const updatedFines = [];
    const touchedBorrowingIds = new Set();

    for (const fine of orderedFines) {
      if (unallocated <= 0) break;

      const remaining = Math.max(
        0,
        Number(fine.assessed_paise) -
          Number(fine.paid_paise) -
          Number(fine.waived_paise),
      );
      if (remaining <= 0) continue;

      const alloc = Math.min(remaining, unallocated);
      unallocated -= alloc;

      const newPaid = Number(fine.paid_paise) + alloc;
      const newRemaining =
        Number(fine.assessed_paise) - newPaid - Number(fine.waived_paise);
      const newStatus = newRemaining === 0 ? "PAID" : "PARTIAL";

      await conn.query(
        `
        INSERT INTO payment_allocations (payment_id, fine_id, allocated_paise)
        VALUES (?, ?, ?)
        `,
        [paymentId, fine.id, alloc],
      );

      await conn.query(
        `
        UPDATE fines
        SET
          paid_paise = ?,
          status = ?,
          finalized_at = COALESCE(finalized_at, NOW())
        WHERE id = ?
        `,
        [newPaid, newStatus, fine.id],
      );

      if (fine.borrowing_id && newRemaining === 0) {
        touchedBorrowingIds.add(Number(fine.borrowing_id));
      }

      allocations.push({
        payment_id: paymentId,
        fine_id: fine.id,
        allocated_paise: alloc,
      });

      updatedFines.push({
        id: fine.id,
        assessed_paise: Number(fine.assessed_paise),
        paid_paise: newPaid,
        waived_paise: Number(fine.waived_paise),
        remaining_paise: newRemaining,
        status: newStatus,
      });
    }

    for (const borrowingId of touchedBorrowingIds) {
      await syncBorrowingFinePaidFlag(conn, borrowingId);
    }

    await writeAudit(conn, actor, {
      action: "PAYMENT_COLLECTED",
      entityType: "payments",
      entityId: String(paymentId),
      after: {
        payment_id: paymentId,
        receipt_no: receiptNo,
        member_id: memberId,
        amount_paise: paymentAmount,
        method,
        allocations,
      },
    });

    return {
      payment: {
        id: paymentId,
        receipt_no: receiptNo,
        member_id: memberId,
        amount_paise: paymentAmount,
        currency: "INR",
        method,
        status: "SUCCEEDED",
      },
      allocations,
      updated_fines: updatedFines,
    };
  });
};

/**
 * Generate an official PDF payment receipt for a payment record.
 */
exports.generateReceiptPdf = async (paymentId) => {
  const [[payment]] = await db.query(
    `
    SELECT
      p.*,
      m.full_name AS member_name,
      m.member_code,
      m.email AS member_email,
      m.phone AS member_phone,
      u.full_name AS collected_by_name
    FROM payments p
    JOIN members m ON m.id = p.member_id
    LEFT JOIN users u ON u.id = p.collected_by_user_id
    WHERE p.id = ?
    `,
    [Number(paymentId)],
  );

  if (!payment) {
    throw new AppError("Payment record not found", 404, {
      code: "PAYMENT_NOT_FOUND",
    });
  }

  const [allocations] = await db.query(
    `
    SELECT
      pa.allocated_paise,
      f.id AS fine_id,
      f.fine_type,
      f.assessed_paise,
      f.late_days,
      f.status AS fine_status,
      bk.title AS book_title
    FROM payment_allocations pa
    JOIN fines f ON f.id = pa.fine_id
    LEFT JOIN borrowings b ON b.id = f.borrowing_id
    LEFT JOIN books bk ON bk.id = b.book_id
    WHERE pa.payment_id = ?
    ORDER BY pa.fine_id ASC
    `,
    [payment.id],
  );

  const [settingsRows] = await db.query("SELECT * FROM settings LIMIT 1");
  const settings = settingsRows[0] || {};
  const libraryName = settings.library_name || "Librarium Institutional Library";
  const libraryAddress = settings.library_address || "";
  const libraryEmail = settings.library_email || "";
  const libraryPhone = settings.library_phone || "";

  const buffer = await buildPdfBuffer((doc) => {
    // Institutional Letterhead
    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor("#0F172A")
      .text(libraryName, 48, 48);

    const contactLine = [libraryAddress, libraryEmail, libraryPhone]
      .filter(Boolean)
      .join("  |  ");
    if (contactLine) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#475569")
        .text(contactLine, 48, 70);
    }

    doc
      .moveTo(48, 90)
      .lineTo(547, 90)
      .lineWidth(1.5)
      .strokeColor("#1E293B")
      .stroke();

    // Receipt Header
    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .fillColor("#0F172A")
      .text("OFFICIAL PAYMENT RECEIPT", 48, 106);

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#334155")
      .text(`Receipt No: ${payment.receipt_no}`, 350, 106, { align: "right" })
      .text(
        `Date: ${new Date(payment.paid_at || Date.now()).toISOString().replace("T", " ").slice(0, 19)} UTC`,
        350,
        121,
        { align: "right" },
      );

    // Patron & Payment Info Box
    doc
      .rect(48, 145, 499, 76)
      .fillAndStroke("#F8FAFC", "#CBD5E1");

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#475569")
      .text("PATRON DETAILS", 60, 156)
      .text("PAYMENT DETAILS", 310, 156);

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#0F172A")
      .text(payment.member_name || "Patron", 60, 172)
      .text(`Member Code: ${payment.member_code || `MEM-${payment.member_id}`}`, 60, 187)
      .text(`Email: ${payment.member_email || "-"}`, 60, 202);

    doc
      .text(`Method: ${payment.method}`, 310, 172)
      .text(`Status: ${payment.status}`, 310, 187)
      .text(`Collected By: ${payment.collected_by_name || "Circulation Desk"}`, 310, 202);

    // Allocations Table
    let y = 242;
    doc
      .rect(48, y, 499, 24)
      .fill("#1E293B");

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#FFFFFF")
      .text("Fine #", 56, y + 7, { width: 50 })
      .text("Category", 110, y + 7, { width: 90 })
      .text("Item / Description", 205, y + 7, { width: 170 })
      .text("Assessed", 380, y + 7, { width: 75, align: "right" })
      .text("Allocated", 460, y + 7, { width: 78, align: "right" });

    y += 24;

    allocations.forEach((item, index) => {
      if (index % 2 === 1) {
        doc.rect(48, y, 499, 22).fill("#F8FAFC");
      }
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#0F172A")
        .text(`#${item.fine_id}`, 56, y + 6, { width: 50 })
        .text(item.fine_type, 110, y + 6, { width: 90 })
        .text(item.book_title || "Library Fee", 205, y + 6, {
          width: 170,
          ellipsis: true,
        })
        .text(formatRupees(item.assessed_paise), 380, y + 6, {
          width: 75,
          align: "right",
        })
        .text(formatRupees(item.allocated_paise), 460, y + 6, {
          width: 78,
          align: "right",
        });

      doc
        .moveTo(48, y + 22)
        .lineTo(547, y + 22)
        .lineWidth(0.5)
        .strokeColor("#E2E8F0")
        .stroke();

      y += 22;
    });

    // Total Row
    y += 10;
    doc
      .rect(320, y, 227, 28)
      .fillAndStroke("#F1F5F9", "#CBD5E1");

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor("#0F172A")
      .text("TOTAL PAID", 332, y + 8)
      .text(formatRupees(payment.amount_paise), 420, y + 8, {
        width: 115,
        align: "right",
      });

    // Footer
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#64748B")
      .text(
        `This is a system-generated institutional receipt (${payment.receipt_no}). Amounts are recorded in integer paise.`,
        48,
        760,
        { align: "center", width: 499 },
      );
  });

  return {
    buffer,
    filename: `receipt-${payment.receipt_no}.pdf`,
    payment,
  };
};

// ==========================================
// Online Payment Orders & Signed Webhooks
// ==========================================

function getWebhookSecret() {
  if (process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.trim()) {
    return process.env.PAYMENT_WEBHOOK_SECRET.trim();
  }
  if (process.env.NODE_ENV === "production") {
    throw new AppError("PAYMENT_WEBHOOK_SECRET is not configured", 500, {
      code: "WEBHOOK_SECRET_MISSING",
    });
  }
  return "librarium_dev_webhook_secret";
}

function computeWebhookSignature(rawPayload, secret = getWebhookSecret()) {
  const buf = Buffer.isBuffer(rawPayload)
    ? rawPayload
    : Buffer.from(typeof rawPayload === "string" ? rawPayload : JSON.stringify(rawPayload || {}));
  return crypto.createHmac("sha256", secret).update(buf).digest("hex");
}

function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!signatureHeader || typeof signatureHeader !== "string") {
    throw new AppError("Missing payment webhook signature header", 401, {
      code: "MISSING_WEBHOOK_SIGNATURE",
    });
  }
  const secret = getWebhookSecret();
  const expected = computeWebhookSignature(rawBody, secret);
  const provided = signatureHeader.trim().replace(/^sha256=/i, "");

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new AppError("Invalid payment webhook signature", 401, {
      code: "INVALID_WEBHOOK_SIGNATURE",
    });
  }
}

async function settleOnlineOrderInTx(conn, paymentRow, gatewayPaymentId, actor = {}) {
  let fineIds = [];
  try {
    const raw = paymentRow.order_fine_ids_json;
    const parsed = Array.isArray(raw) ? raw : typeof raw === "string" ? JSON.parse(raw) : [];
    fineIds = parsed.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  } catch {
    fineIds = [];
  }

  if (fineIds.length === 0) {
    throw new AppError("Online payment order has no fine allocations", 400, {
      code: "MISSING_ORDER_FINES",
    });
  }

  const placeholders = fineIds.map(() => "?").join(", ");
  const [fineRows] = await conn.query(
    `
    SELECT *
    FROM fines
    WHERE id IN (${placeholders})
    ORDER BY id ASC
    FOR UPDATE
    `,
    fineIds
  );

  let unallocated = Number(paymentRow.amount_paise);
  const allocations = [];
  const touchedBorrowingIds = new Set();

  for (const fine of fineRows) {
    if (unallocated <= 0) break;
    const remaining = Math.max(
      0,
      Number(fine.assessed_paise) - Number(fine.paid_paise) - Number(fine.waived_paise)
    );
    if (remaining <= 0) continue;

    const alloc = Math.min(remaining, unallocated);
    unallocated -= alloc;

    const newPaid = Number(fine.paid_paise) + alloc;
    const newRemaining = Number(fine.assessed_paise) - newPaid - Number(fine.waived_paise);
    const newStatus = newRemaining === 0 ? "PAID" : "PARTIAL";

    await conn.query(
      `
      INSERT INTO payment_allocations (payment_id, fine_id, allocated_paise)
      VALUES (?, ?, ?)
      `,
      [paymentRow.id, fine.id, alloc]
    );

    await conn.query(
      `
      UPDATE fines
      SET paid_paise = ?, status = ?, finalized_at = COALESCE(finalized_at, NOW())
      WHERE id = ?
      `,
      [newPaid, newStatus, fine.id]
    );

    if (fine.borrowing_id && newRemaining === 0) {
      touchedBorrowingIds.add(Number(fine.borrowing_id));
    }

    allocations.push({
      payment_id: paymentRow.id,
      fine_id: fine.id,
      allocated_paise: alloc,
    });
  }

  for (const borrowingId of touchedBorrowingIds) {
    await syncBorrowingFinePaidFlag(conn, borrowingId);
  }

  await conn.query(
    `
    UPDATE payments
    SET
      status = 'SUCCEEDED',
      gateway_payment_id = ?,
      paid_at = NOW()
    WHERE id = ?
    `,
    [gatewayPaymentId, paymentRow.id]
  );

  try {
    const [[memberRow]] = await conn.query(
      "SELECT full_name, user_id FROM members WHERE id = ? LIMIT 1",
      [paymentRow.member_id]
    );
    if (memberRow) {
      await conn.query(
        `
        INSERT INTO notifications (user_id, title, message, type)
        VALUES (?, ?, ?, 'payment')
        `,
        [
          memberRow.user_id ?? null,
          `Payment Confirmed: ${paymentRow.receipt_no}`,
          `Received Rs. ${(Number(paymentRow.amount_paise) / 100).toFixed(2)} via ${paymentRow.gateway_name || "ONLINE"} for ${memberRow.full_name}.`,
        ]
      );
    }
  } catch {
    // Non-blocking notification insert
  }

  await writeAudit(conn, actor, {
    action: "ONLINE_PAYMENT_CONFIRMED",
    entityType: "payments",
    entityId: String(paymentRow.id),
    after: {
      payment_id: paymentRow.id,
      receipt_no: paymentRow.receipt_no,
      gateway_order_id: paymentRow.gateway_order_id,
      gateway_payment_id: gatewayPaymentId,
      amount_paise: paymentRow.amount_paise,
      allocations,
    },
  });

  const [[updatedPayment]] = await conn.query(
    "SELECT * FROM payments WHERE id = ?",
    [paymentRow.id]
  );

  return {
    idempotent: false,
    payment: updatedPayment,
    allocations,
  };
}

exports.createOnlinePaymentOrder = async ({ fine_ids, provider = "RAZORPAY" } = {}, actor = {}) => {
  const uniqueFineIds = Array.from(
    new Set((Array.isArray(fine_ids) ? fine_ids : []).map(Number)),
  ).filter((id) => Number.isInteger(id) && id > 0);

  if (uniqueFineIds.length === 0) {
    throw new AppError("At least one valid fine_id is required", 400, {
      code: "MISSING_FINE_IDS",
    });
  }

  const normalizedProvider = String(provider || "RAZORPAY").trim().toUpperCase();
  if (!["RAZORPAY", "STRIPE"].includes(normalizedProvider)) {
    throw new AppError("Supported providers are RAZORPAY or STRIPE", 400, {
      code: "UNSUPPORTED_PROVIDER",
    });
  }

  return db.withTransaction(async (conn) => {
    const placeholders = uniqueFineIds.map(() => "?").join(", ");
    const [fineRows] = await conn.query(
      `
      SELECT f.*, m.user_id AS member_user_id, m.full_name AS member_name
      FROM fines f
      JOIN members m ON m.id = f.member_id
      WHERE f.id IN (${placeholders})
      FOR UPDATE
      `,
      uniqueFineIds
    );

    if (fineRows.length !== uniqueFineIds.length) {
      throw new AppError("One or more fine records were not found", 404, {
        code: "FINE_NOT_FOUND",
      });
    }

    const memberIds = new Set(fineRows.map((f) => Number(f.member_id)));
    if (memberIds.size !== 1) {
      throw new AppError("All fines in an online order must belong to the same member", 400, {
        code: "MULTIPLE_MEMBERS",
      });
    }

    const memberId = fineRows[0].member_id;
    const isStaff = ["Admin", "ADMIN", "SUPER_ADMIN", "LIBRARIAN", "ASSISTANT"].includes(
      String(actor?.role || "")
    );
    if (!isStaff && Number(fineRows[0].member_user_id) !== Number(actor?.id)) {
      throw new AppError("You can only create payment orders for your own fines", 403, {
        code: "FORBIDDEN",
      });
    }

    let totalRemaining = 0;
    for (const fine of fineRows) {
      if (fine.status === "PAID" || fine.status === "WAIVED") {
        throw new AppError(`Fine #${fine.id} is already ${fine.status}`, 409, {
          code: "FINE_ALREADY_SETTLED",
        });
      }
      const rem = Math.max(
        0,
        Number(fine.assessed_paise) - Number(fine.paid_paise) - Number(fine.waived_paise)
      );
      totalRemaining += rem;
    }

    if (totalRemaining <= 0) {
      throw new AppError("Selected fines have zero remaining balance", 400, {
        code: "ZERO_BALANCE",
      });
    }

    const receiptNo = await generateSequentialReceiptNo(conn);
    const gatewayOrderId = `ord_${normalizedProvider.toLowerCase()}_${crypto
      .randomBytes(6)
      .toString("hex")}`;

    const [insertRes] = await conn.query(
      `
      INSERT INTO payments (
        receipt_no,
        member_id,
        amount_paise,
        currency,
        method,
        gateway_name,
        gateway_order_id,
        status,
        collected_by_user_id,
        order_fine_ids_json,
        paid_at
      ) VALUES (?, ?, ?, 'INR', 'ONLINE_GATEWAY', ?, ?, 'INITIATED', ?, ?, NOW())
      `,
      [
        receiptNo,
        memberId,
        totalRemaining,
        normalizedProvider,
        gatewayOrderId,
        actor?.id || null,
        JSON.stringify(uniqueFineIds),
      ]
    );

    await writeAudit(conn, actor, {
      action: "ONLINE_ORDER_CREATED",
      entityType: "payments",
      entityId: String(insertRes.insertId),
      after: {
        payment_id: insertRes.insertId,
        receipt_no: receiptNo,
        gateway_name: normalizedProvider,
        gateway_order_id: gatewayOrderId,
        amount_paise: totalRemaining,
        fine_ids: uniqueFineIds,
      },
    });

    return {
      payment_id: insertRes.insertId,
      receipt_no: receiptNo,
      order_id: gatewayOrderId,
      provider: normalizedProvider,
      amount_paise: totalRemaining,
      currency: "INR",
      status: "INITIATED",
      fine_ids: uniqueFineIds,
      test_mode: process.env.NODE_ENV !== "production" && !process.env.RAZORPAY_KEY_ID,
    };
  });
};

exports.processOnlinePaymentWebhook = async (
  provider,
  payload = {},
  rawBody,
  signatureHeader
) => {
  const normalizedProvider = String(provider || "").trim().toUpperCase();
  if (!["RAZORPAY", "STRIPE"].includes(normalizedProvider)) {
    throw new AppError(`Unsupported payment provider "${provider}"`, 400, {
      code: "UNSUPPORTED_PROVIDER",
    });
  }

  verifyWebhookSignature(rawBody, signatureHeader);

  const gatewayOrderId =
    payload.order_id || payload.gateway_order_id || payload.data?.object?.metadata?.order_id;
  const gatewayPaymentId =
    payload.payment_id || payload.gateway_payment_id || payload.data?.object?.id;

  if (!gatewayOrderId || !gatewayPaymentId) {
    throw new AppError("order_id and payment_id are required in webhook payload", 400, {
      code: "INVALID_WEBHOOK_PAYLOAD",
    });
  }

  return db.withTransaction(async (conn) => {
    const [existingByPayment] = await conn.query(
      "SELECT * FROM payments WHERE gateway_payment_id = ? LIMIT 1 FOR UPDATE",
      [String(gatewayPaymentId)]
    );
    if (existingByPayment.length > 0 && existingByPayment[0].status === "SUCCEEDED") {
      return {
        idempotent: true,
        payment: existingByPayment[0],
        allocations: [],
      };
    }

    const [[orderRow]] = await conn.query(
      "SELECT * FROM payments WHERE gateway_order_id = ? LIMIT 1 FOR UPDATE",
      [String(gatewayOrderId)]
    );
    if (!orderRow) {
      throw new AppError(`Order "${gatewayOrderId}" not found`, 404, {
        code: "ORDER_NOT_FOUND",
      });
    }

    if (orderRow.status === "SUCCEEDED") {
      return {
        idempotent: true,
        payment: orderRow,
        allocations: [],
      };
    }

    return settleOnlineOrderInTx(conn, orderRow, String(gatewayPaymentId), {
      role: "GATEWAY_WEBHOOK",
    });
  });
};

exports.completeTestOnlineOrder = async (orderId, actor = {}) => {
  if (process.env.NODE_ENV === "production") {
    throw new AppError("Test checkout completion is disabled in production", 403, {
      code: "TEST_MODE_DISABLED",
    });
  }
  if (!orderId || typeof orderId !== "string") {
    throw new AppError("order_id is required", 400, { code: "VALIDATION_ERROR" });
  }

  const gatewayPaymentId = `pay_sim_${crypto.randomBytes(6).toString("hex")}`;
  return db.withTransaction(async (conn) => {
    const [[orderRow]] = await conn.query(
      "SELECT * FROM payments WHERE gateway_order_id = ? LIMIT 1 FOR UPDATE",
      [orderId.trim()]
    );
    if (!orderRow) {
      throw new AppError("Payment order not found", 404, {
        code: "ORDER_NOT_FOUND",
      });
    }
    if (orderRow.status === "SUCCEEDED") {
      return { idempotent: true, payment: orderRow, allocations: [] };
    }
    return settleOnlineOrderInTx(conn, orderRow, gatewayPaymentId, actor);
  });
};

exports.computeWebhookSignature = computeWebhookSignature;
