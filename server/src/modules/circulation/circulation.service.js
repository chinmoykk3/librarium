const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");
const {
  calculateDueDate,
  calculateBillableLateDays,
} = require("../../utils/datePolicy");
const { recordAudit } = require("../../services/auditService");

const ACTIVE_BORROW_STATUSES = ["Issued", "ISSUED", "OVERDUE"];
const RETURNED_BORROW_STATUSES = ["Returned", "RETURNED"];
const HOLDABLE_CONDITIONS = new Set(["NEW", "GOOD", "FAIR"]);
const DEFAULT_LOAN_DAYS = 14;
const DEFAULT_MAX_LOANS = 3;
const DEFAULT_MAX_RESERVATIONS = 3;
const DEFAULT_MAX_RENEWALS = 2;
const DEFAULT_FINE_PER_DAY_PAISE = 500;
const DEFAULT_MAX_FINE_CAP_PAISE = 50000;
const DEFAULT_REPLACEMENT_COST_PAISE = 50000;
const DEFAULT_DAMAGE_FEE_PAISE = 25000;

const toIsoDateString = (value) => {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return null;
};

const escapeLikePattern = (value) =>
  String(value).replace(/[\\%_]/g, (ch) => `\\${ch}`);

const fetchBranchHolidayDates = async (conn, branchId) => {
  const [rows] = await conn.query(
    `
    SELECT DATE_FORMAT(holiday_date, '%Y-%m-%d') AS holiday_date
    FROM holidays
    WHERE branch_id IS NULL OR branch_id = ?
    `,
    [branchId || 1],
  );
  return rows.map((row) => toIsoDateString(row.holiday_date)).filter(Boolean);
};

const syncBookAvailableCount = async (conn, bookId) => {
  await conn.query(
    `
    UPDATE books
    SET available = (
      SELECT COUNT(*)
      FROM book_copies
      WHERE book_id = ? AND status = 'AVAILABLE'
    )
    WHERE id = ?
    `,
    [bookId, bookId],
  );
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

/**
 * List borrowings with pagination and optional status, member, branch, and search filters.
 */
exports.listBorrowings = async ({
  page = 1,
  limit = 20,
  status,
  member_id,
  branch_id,
  q,
} = {}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;

  const where = [];
  const params = [];

  if (status) {
    const normalized = String(status).trim().toUpperCase();
    if (normalized === "ACTIVE") {
      where.push("b.status IN ('Issued', 'ISSUED', 'OVERDUE')");
    } else if (normalized === "ISSUED") {
      where.push("b.status IN ('Issued', 'ISSUED')");
    } else if (normalized === "RETURNED") {
      where.push("b.status IN ('Returned', 'RETURNED')");
    } else if (normalized === "OVERDUE") {
      where.push(
        "(b.status = 'OVERDUE' OR (b.status IN ('Issued', 'ISSUED') AND b.due_date < CURDATE()))",
      );
    } else {
      where.push("b.status = ?");
      params.push(normalized);
    }
  }

  if (member_id) {
    where.push("b.member_id = ?");
    params.push(Number(member_id));
  }

  if (branch_id) {
    where.push("b.branch_id = ?");
    params.push(Number(branch_id));
  }

  if (q && String(q).trim()) {
    const term = `%${escapeLikePattern(String(q).trim())}%`;
    where.push(
      "(bk.title LIKE ? ESCAPE '\\\\' OR m.full_name LIKE ? ESCAPE '\\\\' OR m.member_code LIKE ? ESCAPE '\\\\' OR bc.barcode LIKE ? ESCAPE '\\\\')",
    );
    params.push(term, term, term, term);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [[countRow]] = await db.query(
    `
    SELECT COUNT(*) AS total
    FROM borrowings b
    JOIN books bk ON bk.id = b.book_id
    JOIN members m ON m.id = b.member_id
    LEFT JOIN book_copies bc ON bc.id = b.copy_id
    ${whereSql}
    `,
    params,
  );

  const [rows] = await db.query(
    `
    SELECT
      b.*,
      bk.title,
      bk.author,
      bk.isbn,
      m.full_name,
      m.member_code,
      m.email AS member_email,
      bc.barcode AS copy_barcode,
      bc.shelf_location,
      bc.condition_grade AS copy_condition,
      br.code AS branch_code,
      br.name AS branch_name
    FROM borrowings b
    JOIN books bk ON bk.id = b.book_id
    JOIN members m ON m.id = b.member_id
    LEFT JOIN book_copies bc ON bc.id = b.copy_id
    LEFT JOIN branches br ON br.id = b.branch_id
    ${whereSql}
    ORDER BY b.id DESC
    LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  const total = Number(countRow?.total || 0);
  return {
    items: rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Atomically issue a physical copy (by copy_barcode or book_id) to a member (by member_code or member_id).
 */
exports.issueBook = async (payload, actor) => {
  const {
    copy_barcode,
    book_id,
    member_code,
    member_id,
    card_barcode,
    branch_id,
    notes,
  } = payload || {};

  if (!member_code && !member_id && !card_barcode) {
    throw new AppError(
      "card_barcode, member_code, or member_id is required",
      400,
      {
        code: "MISSING_MEMBER_IDENTIFIER",
      },
    );
  }

  if (!copy_barcode && !book_id) {
    throw new AppError("copy_barcode or book_id is required", 400, {
      code: "MISSING_COPY_OR_BOOK",
    });
  }

  return db.withTransaction(async (conn) => {
    let resolvedMemberId = member_id ? Number(member_id) : null;

    if (card_barcode && String(card_barcode).trim()) {
      const scanVal = String(card_barcode).trim();
      const [cardRows] = await conn.query(
        `
        SELECT id, member_id, card_number, status, expires_at
        FROM member_cards
        WHERE barcode_value = ? OR card_number = ?
        ORDER BY id DESC
        LIMIT 1
        FOR UPDATE
        `,
        [scanVal, scanVal],
      );

      if (cardRows.length > 0) {
        const card = cardRows[0];
        if (String(card.status).toUpperCase() !== "ACTIVE") {
          throw new AppError(
            `ID card ${card.card_number} is ${card.status} and cannot be used for checkout`,
            409,
            { code: "CARD_NOT_ACTIVE" },
          );
        }
        if (card.expires_at) {
          const todayIso = toIsoDateString(new Date());
          const expIso = toIsoDateString(card.expires_at);
          if (expIso && todayIso && expIso < todayIso) {
            throw new AppError(`ID card ${card.card_number} has expired`, 409, {
              code: "CARD_EXPIRED",
            });
          }
        }
        resolvedMemberId = card.member_id;
      }
    }

    // 1. Lock member and tier policy
    const memberWhere = resolvedMemberId
      ? "m.id = ?"
      : member_code
      ? "m.member_code = ?"
      : "m.member_code = ?";
    const memberParam = resolvedMemberId
      ? resolvedMemberId
      : member_code
      ? String(member_code).trim()
      : String(card_barcode).trim();

    const [[member]] = await conn.query(
      `
      SELECT
        m.*,
        mt.code AS tier_code,
        mt.name AS tier_name,
        mt.max_active_loans,
        mt.loan_days,
        mt.max_renewals,
        mt.grace_days,
        mt.fine_per_day_paise,
        mt.max_fine_cap_paise
      FROM members m
      LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
      WHERE ${memberWhere}
      FOR UPDATE
      `,
      [memberParam],
    );

    if (!member || member.deleted_at) {
      throw new AppError("Member not found", 404, { code: "MEMBER_NOT_FOUND" });
    }

    const memberStatus = String(member.status || "ACTIVE").toUpperCase();
    if (memberStatus !== "ACTIVE") {
      throw new AppError(`Member account is ${memberStatus} and cannot borrow`, 409, {
        code: "MEMBER_NOT_ACTIVE",
      });
    }

    if (member.expiry_date) {
      const todayIso = toIsoDateString(new Date());
      const expiryIso = toIsoDateString(member.expiry_date);
      if (expiryIso && todayIso && expiryIso < todayIso) {
        throw new AppError("Membership has expired", 409, {
          code: "MEMBERSHIP_EXPIRED",
        });
      }
    }

    const maxActiveLoans = Number(member.max_active_loans ?? DEFAULT_MAX_LOANS);
    const [[loanCountRow]] = await conn.query(
      `
      SELECT COUNT(*) AS active_loans
      FROM borrowings
      WHERE member_id = ? AND status IN ('Issued', 'ISSUED', 'OVERDUE')
      `,
      [member.id],
    );

    if (Number(loanCountRow?.active_loans || 0) >= maxActiveLoans) {
      throw new AppError(
        `Member has reached the tier limit of ${maxActiveLoans} active loans`,
        409,
        { code: "LOAN_LIMIT_REACHED" },
      );
    }

    const maxFineCapPaise = Number(
      member.max_fine_cap_paise ?? DEFAULT_MAX_FINE_CAP_PAISE,
    );
    const [[unpaidRow]] = await conn.query(
      `
      SELECT COALESCE(SUM(GREATEST(assessed_paise - paid_paise - waived_paise, 0)), 0) AS unpaid_paise
      FROM fines
      WHERE member_id = ? AND status IN ('PENDING', 'PARTIAL')
      `,
      [member.id],
    );

    const unpaidPaise = Number(unpaidRow?.unpaid_paise || 0);
    if (maxFineCapPaise > 0 && unpaidPaise >= maxFineCapPaise) {
      throw new AppError(
        "Borrowing blocked: member unpaid fines have reached the maximum cap",
        409,
        { code: "UNPAID_FINES_CAP_EXCEEDED" },
      );
    }

    // 2. Lock target physical copy (by barcode or first AVAILABLE/member-RESERVED copy)
    let copy;
    if (copy_barcode) {
      const [[foundCopy]] = await conn.query(
        `
        SELECT
          bc.*,
          bk.title AS book_title,
          bk.is_reference_only,
          bk.deleted_at AS book_deleted_at
        FROM book_copies bc
        JOIN books bk ON bk.id = bc.book_id
        WHERE bc.barcode = ?
        FOR UPDATE
        `,
        [String(copy_barcode).trim()],
      );

      if (!foundCopy || foundCopy.book_deleted_at) {
        throw new AppError("Book copy not found", 404, {
          code: "BOOK_COPY_NOT_FOUND",
        });
      }

      if (book_id && Number(foundCopy.book_id) !== Number(book_id)) {
        throw new AppError("Copy barcode does not belong to the specified book", 400, {
          code: "BOOK_COPY_MISMATCH",
        });
      }

      copy = foundCopy;
    } else {
      const [[book]] = await conn.query(
        `
        SELECT id, title, is_reference_only, deleted_at
        FROM books
        WHERE id = ?
        FOR UPDATE
        `,
        [Number(book_id)],
      );

      if (!book || book.deleted_at) {
        throw new AppError("Book not found", 404, { code: "BOOK_NOT_FOUND" });
      }

      if (book.is_reference_only) {
        throw new AppError("Reference-only titles cannot be checked out", 409, {
          code: "REFERENCE_ONLY",
        });
      }

      const preferredBranch = Number(branch_id || member.home_branch_id || 1);
      const [[foundCopy]] = await conn.query(
        `
        SELECT
          bc.*,
          ? AS book_title,
          ? AS is_reference_only
        FROM book_copies bc
        WHERE bc.book_id = ?
          AND (
            bc.status = 'AVAILABLE'
            OR (
              bc.status = 'RESERVED'
              AND EXISTS (
                SELECT 1
                FROM reservations r
                WHERE r.assigned_copy_id = bc.id
                  AND r.member_id = ?
                  AND r.status = 'READY'
              )
            )
          )
        ORDER BY
          (bc.status = 'RESERVED') DESC,
          (bc.branch_id = ?) DESC,
          bc.id ASC
        LIMIT 1
        FOR UPDATE
        `,
        [book.title, book.is_reference_only, book.id, member.id, preferredBranch],
      );

      if (!foundCopy) {
        throw new AppError(
          "No available physical copies remain for the requested book",
          409,
          { code: "BOOK_COPY_UNAVAILABLE" },
        );
      }

      copy = foundCopy;
    }

    if (copy.is_reference_only) {
      throw new AppError("Reference-only titles cannot be checked out", 409, {
        code: "REFERENCE_ONLY",
      });
    }

    const [[readyHold]] = await conn.query(
      `
      SELECT id, assigned_copy_id
      FROM reservations
      WHERE book_id = ?
        AND member_id = ?
        AND status = 'READY'
        AND (assigned_copy_id IS NULL OR assigned_copy_id = ?)
      ORDER BY (assigned_copy_id = ?) DESC, id ASC
      LIMIT 1
      FOR UPDATE
      `,
      [copy.book_id, member.id, copy.id, copy.id],
    );

    if (copy.status === "RESERVED") {
      if (!readyHold || (readyHold.assigned_copy_id && Number(readyHold.assigned_copy_id) !== Number(copy.id))) {
        throw new AppError("Copy is currently reserved for another patron", 409, {
          code: "BOOK_COPY_RESERVED",
        });
      }
    } else if (copy.status !== "AVAILABLE") {
      throw new AppError(`Book copy is unavailable (status: ${copy.status})`, 409, {
        code: "BOOK_COPY_UNAVAILABLE",
      });
    }

    // 3. Holiday-aware due date & fine snapshot
    const effectiveBranchId = Number(
      branch_id || copy.branch_id || member.home_branch_id || 1,
    );
    const holidayDates = await fetchBranchHolidayDates(conn, effectiveBranchId);
    const loanDays = Number(member.loan_days ?? DEFAULT_LOAN_DAYS);
    const fineRatePaise = Number(
      member.fine_per_day_paise ?? DEFAULT_FINE_PER_DAY_PAISE,
    );
    const dueDate = toIsoDateString(
      calculateDueDate(new Date(), loanDays, holidayDates),
    );

    // 4. Persist borrowing, copy status, book availability, hold fulfillment, audit log
    const [insertRes] = await conn.query(
      `
      INSERT INTO borrowings (
        member_id,
        book_id,
        copy_id,
        branch_id,
        issued_by_user_id,
        issue_date,
        due_date,
        status,
        fine_rate_snapshot_paise,
        notes
      ) VALUES (?, ?, ?, ?, ?, NOW(), ?, 'ISSUED', ?, ?)
      `,
      [
        member.id,
        copy.book_id,
        copy.id,
        effectiveBranchId,
        actor?.id || 1,
        dueDate,
        fineRatePaise,
        notes || null,
      ],
    );

    await conn.query("UPDATE book_copies SET status = 'ISSUED' WHERE id = ?", [
      copy.id,
    ]);
    await syncBookAvailableCount(conn, copy.book_id);

    if (readyHold) {
      await conn.query(
        "UPDATE reservations SET status = 'FULFILLED', assigned_copy_id = ? WHERE id = ?",
        [copy.id, readyHold.id],
      );
    }

    const borrowingId = insertRes.insertId;
    await writeAudit(conn, actor, {
      action: "BOOK_ISSUED",
      entityType: "borrowings",
      entityId: String(borrowingId),
      after: {
        borrowing_id: borrowingId,
        member_id: member.id,
        member_code: member.member_code,
        book_id: copy.book_id,
        copy_id: copy.id,
        copy_barcode: copy.barcode,
        branch_id: effectiveBranchId,
        due_date: dueDate,
        fine_rate_snapshot_paise: fineRatePaise,
        fulfilled_reservation_id: readyHold?.id || null,
      },
    });

    return {
      id: borrowingId,
      member_id: member.id,
      member_code: member.member_code,
      member_name: member.full_name,
      book_id: copy.book_id,
      book_title: copy.book_title,
      copy_id: copy.id,
      copy_barcode: copy.barcode,
      branch_id: effectiveBranchId,
      due_date: dueDate,
      fine_rate_snapshot_paise: fineRatePaise,
      status: "ISSUED",
      fulfilled_reservation_id: readyHold?.id || null,
    };
  });
};

/**
 * Atomically return a borrowed copy, freeze any late/damage fines, and promote oldest QUEUED reservation.
 */
exports.returnBook = async (borrowingId, payload, actor) => {
  const conditionGrade = String(payload?.condition_grade || "GOOD").toUpperCase();
  const explicitDamageFee =
    payload?.damage_fee_paise !== undefined && payload?.damage_fee_paise !== null
      ? Number(payload.damage_fee_paise)
      : undefined;

  return db.withTransaction(async (conn) => {
    const [[borrow]] = await conn.query(
      `
      SELECT
        b.*,
        bk.title AS book_title,
        bk.replacement_cost_paise,
        bc.id AS copy_row_id,
        bc.barcode AS copy_barcode,
        bc.branch_id AS copy_branch_id,
        m.full_name AS member_name,
        m.home_branch_id,
        mt.grace_days,
        mt.fine_per_day_paise,
        mt.max_fine_cap_paise
      FROM borrowings b
      JOIN books bk ON bk.id = b.book_id
      LEFT JOIN book_copies bc ON bc.id = b.copy_id
      JOIN members m ON m.id = b.member_id
      LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
      WHERE b.id = ?
      FOR UPDATE
      `,
      [Number(borrowingId)],
    );

    if (!borrow) {
      throw new AppError("Borrowing record not found", 404, {
        code: "BORROWING_NOT_FOUND",
      });
    }

    if (RETURNED_BORROW_STATUSES.includes(borrow.status)) {
      throw new AppError("Book has already been returned", 409, {
        code: "ALREADY_RETURNED",
      });
    }

    if (borrow.status === "LOST") {
      throw new AppError("Borrowing is marked LOST and cannot be returned via standard return", 409, {
        code: "BORROWING_MARKED_LOST",
      });
    }

    const effectiveBranchId = Number(
      borrow.branch_id || borrow.copy_branch_id || borrow.home_branch_id || 1,
    );
    const holidayDates = await fetchBranchHolidayDates(conn, effectiveBranchId);

    const graceDays = Number(borrow.grace_days ?? 0);
    const billableLateDays = Number(
      calculateBillableLateDays(borrow.due_date, new Date(), graceDays, holidayDates) || 0,
    );
    const ratePaise = Number(
      borrow.fine_rate_snapshot_paise ??
        borrow.fine_per_day_paise ??
        DEFAULT_FINE_PER_DAY_PAISE,
    );
    const maxFineCapPaise = Number(
      borrow.max_fine_cap_paise ?? DEFAULT_MAX_FINE_CAP_PAISE,
    );
    const rawLatePaise = billableLateDays * ratePaise;
    const assessedLatePaise =
      maxFineCapPaise > 0 ? Math.min(rawLatePaise, maxFineCapPaise) : rawLatePaise;

    const assessedFines = [];
    if (assessedLatePaise > 0) {
      const [lateFineRes] = await conn.query(
        `
        INSERT INTO fines (
          member_id,
          borrowing_id,
          fine_type,
          assessed_paise,
          late_days,
          status,
          finalized_at
        ) VALUES (?, ?, 'LATE_RETURN', ?, ?, 'PENDING', NOW())
        `,
        [borrow.member_id, borrow.id, assessedLatePaise, billableLateDays],
      );
      assessedFines.push({
        id: lateFineRes.insertId,
        fine_type: "LATE_RETURN",
        assessed_paise: assessedLatePaise,
        late_days: billableLateDays,
      });
    }

    let damagePaise = 0;
    if (conditionGrade === "DAMAGED") {
      damagePaise =
        explicitDamageFee !== undefined && Number.isInteger(explicitDamageFee) && explicitDamageFee >= 0
          ? explicitDamageFee
          : Number(borrow.replacement_cost_paise) > 0
            ? Number(borrow.replacement_cost_paise)
            : DEFAULT_DAMAGE_FEE_PAISE;

      const [damageFineRes] = await conn.query(
        `
        INSERT INTO fines (
          member_id,
          borrowing_id,
          fine_type,
          assessed_paise,
          late_days,
          status,
          finalized_at
        ) VALUES (?, ?, 'DAMAGE', ?, 0, ?, NOW())
        `,
        [
          borrow.member_id,
          borrow.id,
          damagePaise,
          damagePaise > 0 ? "PENDING" : "PAID",
        ],
      );
      assessedFines.push({
        id: damageFineRes.insertId,
        fine_type: "DAMAGE",
        assessed_paise: damagePaise,
        late_days: 0,
      });
    }

    const totalAssessedPaise = assessedLatePaise + damagePaise;
    const fineRupees = Number((totalAssessedPaise / 100).toFixed(2));

    await conn.query(
      `
      UPDATE borrowings
      SET
        status = 'RETURNED',
        return_date = NOW(),
        return_condition = ?,
        returned_by_user_id = ?,
        fine = ?,
        notes = COALESCE(?, notes)
      WHERE id = ?
      `,
      [
        conditionGrade,
        actor?.id || null,
        fineRupees,
        payload?.notes ?? null,
        borrow.id,
      ],
    );

    // Check oldest QUEUED reservation for this title
    const [[nextHold]] = await conn.query(
      `
      SELECT *
      FROM reservations
      WHERE book_id = ? AND status = 'QUEUED'
      ORDER BY queue_position ASC, created_at ASC, id ASC
      LIMIT 1
      FOR UPDATE
      `,
      [borrow.book_id],
    );

    let promotedReservation = null;
    let nextCopyStatus = "AVAILABLE";

    if (nextHold && HOLDABLE_CONDITIONS.has(conditionGrade)) {
      nextCopyStatus = "RESERVED";
      if (borrow.copy_id) {
        await conn.query(
          "UPDATE book_copies SET status = 'RESERVED', condition_grade = ? WHERE id = ?",
          [conditionGrade, borrow.copy_id],
        );
      }

      await conn.query(
        `
        UPDATE reservations
        SET
          status = 'READY',
          assigned_copy_id = ?,
          ready_at = NOW(),
          expires_at = DATE_ADD(NOW(), INTERVAL 48 HOUR)
        WHERE id = ?
        `,
        [borrow.copy_id || null, nextHold.id],
      );

      promotedReservation = {
        id: nextHold.id,
        member_id: nextHold.member_id,
        book_id: nextHold.book_id,
        assigned_copy_id: borrow.copy_id || null,
        status: "READY",
      };
    } else {
      nextCopyStatus =
        conditionGrade === "DAMAGED"
          ? "MAINTENANCE"
          : conditionGrade === "LOST"
            ? "LOST"
            : "AVAILABLE";
      if (borrow.copy_id) {
        await conn.query(
          "UPDATE book_copies SET status = ?, condition_grade = ? WHERE id = ?",
          [nextCopyStatus, conditionGrade, borrow.copy_id],
        );
      }
    }

    await syncBookAvailableCount(conn, borrow.book_id);

    await writeAudit(conn, actor, {
      action: "BOOK_RETURNED",
      entityType: "borrowings",
      entityId: String(borrow.id),
      before: { status: borrow.status, due_date: toIsoDateString(borrow.due_date) },
      after: {
        status: "RETURNED",
        return_condition: conditionGrade,
        copy_status: nextCopyStatus,
        billable_late_days: billableLateDays,
        total_assessed_paise: totalAssessedPaise,
        promoted_reservation_id: promotedReservation?.id || null,
      },
    });

    return {
      id: borrow.id,
      book_id: borrow.book_id,
      copy_id: borrow.copy_id,
      status: "RETURNED",
      return_condition: conditionGrade,
      copy_status: nextCopyStatus,
      late_days: billableLateDays,
      total_assessed_paise: totalAssessedPaise,
      assessed_fines: assessedFines,
      next_hold: promotedReservation,
    };
  });
};

/**
 * Renew an active borrowing if within tier max_renewals, member is active, and no QUEUED holds exist.
 */
exports.renewBorrowing = async (borrowingId, actor) => {
  return db.withTransaction(async (conn) => {
    const [[borrow]] = await conn.query(
      `
      SELECT
        b.*,
        m.status AS member_status,
        m.home_branch_id,
        mt.max_renewals,
        mt.loan_days
      FROM borrowings b
      JOIN members m ON m.id = b.member_id
      LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
      WHERE b.id = ?
      FOR UPDATE
      `,
      [Number(borrowingId)],
    );

    if (!borrow) {
      throw new AppError("Borrowing record not found", 404, {
        code: "BORROWING_NOT_FOUND",
      });
    }

    if (!ACTIVE_BORROW_STATUSES.includes(borrow.status)) {
      throw new AppError("Only active borrowings can be renewed", 409, {
        code: "BORROWING_NOT_ACTIVE",
      });
    }

    const memberStatus = String(borrow.member_status || "ACTIVE").toUpperCase();
    if (memberStatus === "SUSPENDED" || memberStatus !== "ACTIVE") {
      throw new AppError(`Cannot renew: member status is ${memberStatus}`, 409, {
        code: "MEMBER_SUSPENDED_OR_INACTIVE",
      });
    }

    const maxRenewals = Number(borrow.max_renewals ?? DEFAULT_MAX_RENEWALS);
    const currentRenewals = Number(borrow.renewal_count || 0);
    if (currentRenewals >= maxRenewals) {
      throw new AppError(
        `Maximum renewal limit (${maxRenewals}) reached for this borrowing`,
        409,
        { code: "MAX_RENEWALS_REACHED" },
      );
    }

    const [[holdRow]] = await conn.query(
      `
      SELECT COUNT(*) AS queued_count
      FROM reservations
      WHERE book_id = ? AND status = 'QUEUED'
      `,
      [borrow.book_id],
    );

    if (Number(holdRow?.queued_count || 0) > 0) {
      throw new AppError(
        "Cannot renew: another patron has a queued reservation for this title",
        409,
        { code: "RESERVATION_QUEUE_EXISTS" },
      );
    }

    const effectiveBranchId = Number(
      borrow.branch_id || borrow.home_branch_id || 1,
    );
    const holidayDates = await fetchBranchHolidayDates(conn, effectiveBranchId);
    const loanDays = Number(borrow.loan_days ?? DEFAULT_LOAN_DAYS);

    const todayIso = toIsoDateString(new Date());
    const currentDueIso = toIsoDateString(borrow.due_date);
    const baseDate =
      currentDueIso && todayIso && currentDueIso > todayIso
        ? currentDueIso
        : todayIso;

    const newDueDate = toIsoDateString(
      calculateDueDate(baseDate, loanDays, holidayDates),
    );
    const newRenewalCount = currentRenewals + 1;

    await conn.query(
      `
      UPDATE borrowings
      SET due_date = ?, renewal_count = ?, status = 'ISSUED'
      WHERE id = ?
      `,
      [newDueDate, newRenewalCount, borrow.id],
    );

    await writeAudit(conn, actor, {
      action: "BOOK_RENEWED",
      entityType: "borrowings",
      entityId: String(borrow.id),
      before: {
        due_date: currentDueIso,
        renewal_count: currentRenewals,
      },
      after: {
        due_date: newDueDate,
        renewal_count: newRenewalCount,
      },
    });

    return {
      id: borrow.id,
      due_date: newDueDate,
      renewal_count: newRenewalCount,
      max_renewals: maxRenewals,
      status: "ISSUED",
    };
  });
};

/**
 * Mark an active borrowing and its physical copy as LOST and assess LOST_ITEM replacement fine.
 */
exports.markLost = async (borrowingId, payload, actor) => {
  return db.withTransaction(async (conn) => {
    const [[borrow]] = await conn.query(
      `
      SELECT
        b.*,
        bk.title AS book_title,
        bk.replacement_cost_paise
      FROM borrowings b
      JOIN books bk ON bk.id = b.book_id
      WHERE b.id = ?
      FOR UPDATE
      `,
      [Number(borrowingId)],
    );

    if (!borrow) {
      throw new AppError("Borrowing record not found", 404, {
        code: "BORROWING_NOT_FOUND",
      });
    }

    if (RETURNED_BORROW_STATUSES.includes(borrow.status) || borrow.status === "LOST") {
      throw new AppError(
        `Cannot mark borrowing as LOST from status ${borrow.status}`,
        409,
        { code: "INVALID_BORROWING_STATE" },
      );
    }

    const explicitCost =
      payload?.replacement_cost_paise !== undefined && payload?.replacement_cost_paise !== null
        ? Number(payload.replacement_cost_paise)
        : undefined;

    const assessedPaise =
      explicitCost !== undefined && Number.isInteger(explicitCost) && explicitCost > 0
        ? explicitCost
        : Number(borrow.replacement_cost_paise) > 0
          ? Number(borrow.replacement_cost_paise)
          : DEFAULT_REPLACEMENT_COST_PAISE;

    const fineRupees = Number((assessedPaise / 100).toFixed(2));

    await conn.query(
      `
      UPDATE borrowings
      SET
        status = 'LOST',
        return_condition = 'LOST',
        returned_by_user_id = ?,
        fine = ?,
        notes = COALESCE(?, notes)
      WHERE id = ?
      `,
      [actor?.id || null, fineRupees, payload?.notes ?? null, borrow.id],
    );

    if (borrow.copy_id) {
      await conn.query(
        "UPDATE book_copies SET status = 'LOST', condition_grade = 'LOST' WHERE id = ?",
        [borrow.copy_id],
      );
    }

    const [fineRes] = await conn.query(
      `
      INSERT INTO fines (
        member_id,
        borrowing_id,
        fine_type,
        assessed_paise,
        late_days,
        status,
        finalized_at
      ) VALUES (?, ?, 'LOST_ITEM', ?, 0, 'PENDING', NOW())
      `,
      [borrow.member_id, borrow.id, assessedPaise],
    );

    await syncBookAvailableCount(conn, borrow.book_id);

    await writeAudit(conn, actor, {
      action: "BOOK_MARKED_LOST",
      entityType: "borrowings",
      entityId: String(borrow.id),
      before: { status: borrow.status },
      after: {
        status: "LOST",
        copy_id: borrow.copy_id,
        fine_id: fineRes.insertId,
        assessed_paise: assessedPaise,
      },
    });

    return {
      id: borrow.id,
      status: "LOST",
      copy_id: borrow.copy_id,
      fine: {
        id: fineRes.insertId,
        fine_type: "LOST_ITEM",
        assessed_paise: assessedPaise,
        status: "PENDING",
      },
    };
  });
};

/**
 * List waitlist reservations with pagination and filters.
 */
exports.listReservations = async ({
  page = 1,
  limit = 20,
  status,
  book_id,
  member_id,
} = {}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;

  const where = [];
  const params = [];

  if (status) {
    where.push("r.status = ?");
    params.push(String(status).trim().toUpperCase());
  }
  if (book_id) {
    where.push("r.book_id = ?");
    params.push(Number(book_id));
  }
  if (member_id) {
    where.push("r.member_id = ?");
    params.push(Number(member_id));
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [[countRow]] = await db.query(
    `SELECT COUNT(*) AS total FROM reservations r ${whereSql}`,
    params,
  );

  const [rows] = await db.query(
    `
    SELECT
      r.*,
      bk.title AS book_title,
      bk.author AS book_author,
      m.full_name AS member_name,
      m.member_code,
      br.name AS pickup_branch_name,
      bc.barcode AS assigned_copy_barcode
    FROM reservations r
    JOIN books bk ON bk.id = r.book_id
    JOIN members m ON m.id = r.member_id
    LEFT JOIN branches br ON br.id = r.pickup_branch_id
    LEFT JOIN book_copies bc ON bc.id = r.assigned_copy_id
    ${whereSql}
    ORDER BY
      FIELD(r.status, 'READY', 'QUEUED', 'FULFILLED', 'EXPIRED', 'CANCELLED'),
      r.queue_position ASC,
      r.id DESC
    LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  const total = Number(countRow?.total || 0);
  return {
    items: rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Create a waitlist reservation for a book, assigning queue_position and blocking duplicate active holds.
 */
exports.createReservation = async (payload, actor) => {
  const { book_id, member_id, member_code, pickup_branch_id } = payload || {};

  if (!book_id) {
    throw new AppError("book_id is required", 400, { code: "MISSING_BOOK_ID" });
  }
  if (!member_id && !member_code) {
    throw new AppError("member_id or member_code is required", 400, {
      code: "MISSING_MEMBER_IDENTIFIER",
    });
  }

  return db.withTransaction(async (conn) => {
    const memberWhere = member_code ? "m.member_code = ?" : "m.id = ?";
    const memberParam = member_code ? String(member_code).trim() : Number(member_id);

    const [[member]] = await conn.query(
      `
      SELECT m.*, mt.max_reservations
      FROM members m
      LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
      WHERE ${memberWhere}
      FOR UPDATE
      `,
      [memberParam],
    );

    if (!member || member.deleted_at) {
      throw new AppError("Member not found", 404, { code: "MEMBER_NOT_FOUND" });
    }

    if (String(member.status || "ACTIVE").toUpperCase() !== "ACTIVE") {
      throw new AppError("Only active members can place reservations", 409, {
        code: "MEMBER_NOT_ACTIVE",
      });
    }

    const [[book]] = await conn.query(
      "SELECT id, title, deleted_at FROM books WHERE id = ? FOR UPDATE",
      [Number(book_id)],
    );

    if (!book || book.deleted_at) {
      throw new AppError("Book not found", 404, { code: "BOOK_NOT_FOUND" });
    }

    const [[duplicate]] = await conn.query(
      `
      SELECT id, status
      FROM reservations
      WHERE book_id = ? AND member_id = ? AND status IN ('QUEUED', 'READY')
      LIMIT 1
      `,
      [book.id, member.id],
    );

    if (duplicate) {
      throw new AppError(
        "Member already has an active reservation for this title",
        409,
        { code: "DUPLICATE_RESERVATION" },
      );
    }

    const maxReservations = Number(
      member.max_reservations ?? DEFAULT_MAX_RESERVATIONS,
    );
    const [[memberActiveCount]] = await conn.query(
      `
      SELECT COUNT(*) AS active_holds
      FROM reservations
      WHERE member_id = ? AND status IN ('QUEUED', 'READY')
      `,
      [member.id],
    );

    if (Number(memberActiveCount?.active_holds || 0) >= maxReservations) {
      throw new AppError(
        `Member has reached the maximum of ${maxReservations} active reservations`,
        409,
        { code: "RESERVATION_LIMIT_REACHED" },
      );
    }

    const [[maxPosRow]] = await conn.query(
      `
      SELECT COALESCE(MAX(queue_position), 0) AS max_pos
      FROM reservations
      WHERE book_id = ? AND status IN ('QUEUED', 'READY')
      `,
      [book.id],
    );

    const queuePosition = Number(maxPosRow?.max_pos || 0) + 1;
    const branchId = Number(pickup_branch_id || member.home_branch_id || 1);

    const [insertRes] = await conn.query(
      `
      INSERT INTO reservations (
        book_id,
        member_id,
        pickup_branch_id,
        queue_position,
        status
      ) VALUES (?, ?, ?, ?, 'QUEUED')
      `,
      [book.id, member.id, branchId, queuePosition],
    );

    const reservationId = insertRes.insertId;
    await writeAudit(conn, actor, {
      action: "RESERVATION_CREATED",
      entityType: "reservations",
      entityId: String(reservationId),
      after: {
        reservation_id: reservationId,
        book_id: book.id,
        member_id: member.id,
        pickup_branch_id: branchId,
        queue_position: queuePosition,
      },
    });

    return {
      id: reservationId,
      book_id: book.id,
      book_title: book.title,
      member_id: member.id,
      member_name: member.full_name,
      pickup_branch_id: branchId,
      queue_position: queuePosition,
      status: "QUEUED",
    };
  });
};

/**
 * Cancel an active reservation; if it was READY with an assigned copy, promote next QUEUED or release copy.
 */
exports.cancelReservation = async (reservationId, actor) => {
  return db.withTransaction(async (conn) => {
    const [[reservation]] = await conn.query(
      "SELECT * FROM reservations WHERE id = ? FOR UPDATE",
      [Number(reservationId)],
    );

    if (!reservation) {
      throw new AppError("Reservation not found", 404, {
        code: "RESERVATION_NOT_FOUND",
      });
    }

    if (!["QUEUED", "READY"].includes(reservation.status)) {
      throw new AppError(
        `Reservation cannot be cancelled from status ${reservation.status}`,
        409,
        { code: "INVALID_RESERVATION_STATE" },
      );
    }

    await conn.query(
      "UPDATE reservations SET status = 'CANCELLED' WHERE id = ?",
      [reservation.id],
    );

    let promotedReservation = null;
    if (reservation.status === "READY" && reservation.assigned_copy_id) {
      const [[nextHold]] = await conn.query(
        `
        SELECT *
        FROM reservations
        WHERE book_id = ? AND status = 'QUEUED'
        ORDER BY queue_position ASC, created_at ASC, id ASC
        LIMIT 1
        FOR UPDATE
        `,
        [reservation.book_id],
      );

      if (nextHold) {
        await conn.query(
          `
          UPDATE reservations
          SET
            status = 'READY',
            assigned_copy_id = ?,
            ready_at = NOW(),
            expires_at = DATE_ADD(NOW(), INTERVAL 48 HOUR)
          WHERE id = ?
          `,
          [reservation.assigned_copy_id, nextHold.id],
        );
        promotedReservation = {
          id: nextHold.id,
          member_id: nextHold.member_id,
          assigned_copy_id: reservation.assigned_copy_id,
        };
      } else {
        await conn.query(
          "UPDATE book_copies SET status = 'AVAILABLE' WHERE id = ? AND status = 'RESERVED'",
          [reservation.assigned_copy_id],
        );
        await syncBookAvailableCount(conn, reservation.book_id);
      }
    }

    await writeAudit(conn, actor, {
      action: "RESERVATION_CANCELLED",
      entityType: "reservations",
      entityId: String(reservation.id),
      before: { status: reservation.status },
      after: {
        status: "CANCELLED",
        promoted_reservation_id: promotedReservation?.id || null,
      },
    });

    return {
      id: reservation.id,
      status: "CANCELLED",
      promoted_reservation: promotedReservation,
    };
  });
};

/**
 * Find active overdue borrowings and READY holds expiring within 24 hours,
 * insert user-scoped notifications (deduplicated per day), and return summary counts.
 */
exports.dispatchOverdueReminders = async (actor) => {
  return db.withTransaction(async (conn) => {
    const [overdueBorrowings] = await conn.query(
      `
      SELECT
        b.id AS borrowing_id,
        b.due_date,
        bk.title AS book_title,
        m.id AS member_id,
        m.user_id,
        m.full_name AS member_name,
        DATEDIFF(CURDATE(), b.due_date) AS days_overdue
      FROM borrowings b
      JOIN books bk ON bk.id = b.book_id
      JOIN members m ON m.id = b.member_id
      WHERE b.status IN ('Issued', 'ISSUED', 'OVERDUE')
        AND b.due_date < CURDATE()
      ORDER BY b.due_date ASC
      `,
    );

    const [expiringHolds] = await conn.query(
      `
      SELECT
        r.id AS reservation_id,
        r.expires_at,
        bk.title AS book_title,
        m.id AS member_id,
        m.user_id,
        m.full_name AS member_name
      FROM reservations r
      JOIN books bk ON bk.id = r.book_id
      JOIN members m ON m.id = r.member_id
      WHERE r.status = 'READY'
        AND r.expires_at IS NOT NULL
        AND r.expires_at <= DATE_ADD(NOW(), INTERVAL 24 HOUR)
        AND r.expires_at >= NOW()
      ORDER BY r.expires_at ASC
      `,
    );

    let overdueNotificationsCreated = 0;
    let holdNotificationsCreated = 0;

    const insertNotificationIfNewToday = async ({
      userId,
      title,
      message,
      type,
    }) => {
      const [existing] = await conn.query(
        `
        SELECT id
        FROM notifications
        WHERE DATE(created_at) = CURDATE()
          AND title = ?
          AND message = ?
          AND ((? IS NULL AND user_id IS NULL) OR user_id = ?)
        LIMIT 1
        `,
        [title, message, userId, userId],
      );

      if (existing.length > 0) {
        return false;
      }

      await conn.query(
        `
        INSERT INTO notifications (user_id, title, message, type, is_read)
        VALUES (?, ?, ?, ?, 0)
        `,
        [userId, title, message, type],
      );
      return true;
    };

    for (const loan of overdueBorrowings) {
      const dueStr = toIsoDateString(loan.due_date);
      const title = `Overdue Notice: ${loan.book_title}`;
      const message = `Loan #${loan.borrowing_id} for "${loan.book_title}" (${loan.member_name}) was due on ${dueStr} (${Math.max(1, Number(loan.days_overdue || 1))} day(s) overdue).`;

      const created = await insertNotificationIfNewToday({
        userId: loan.user_id ?? null,
        title,
        message,
        type: "warning",
      });
      if (created) overdueNotificationsCreated += 1;
    }

    for (const hold of expiringHolds) {
      const expiresStr = new Date(hold.expires_at)
        .toISOString()
        .replace("T", " ")
        .slice(0, 16);
      const title = `Hold Expiring Soon: ${hold.book_title}`;
      const message = `Reservation #${hold.reservation_id} for "${hold.book_title}" (${hold.member_name}) expires at ${expiresStr} UTC.`;

      const created = await insertNotificationIfNewToday({
        userId: hold.user_id ?? null,
        title,
        message,
        type: "info",
      });
      if (created) holdNotificationsCreated += 1;
    }

    const summary = {
      overdue_borrowings_found: overdueBorrowings.length,
      overdue_notifications_created: overdueNotificationsCreated,
      expiring_holds_found: expiringHolds.length,
      hold_notifications_created: holdNotificationsCreated,
      total_notifications_created:
        overdueNotificationsCreated + holdNotificationsCreated,
    };

    await writeAudit(conn, actor, {
      action: "OVERDUE_REMINDERS_DISPATCHED",
      entityType: "notifications",
      entityId: "batch",
      after: summary,
    });

    return summary;
  });
};
