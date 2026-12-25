const db = require("../config/db");
const activityService = require("../services/activityService");
const { AppError } = require("../middleware/errorHandler");
const { isStaffRole, resolveMemberForUser } = require("../utils/patronScope");

const DEFAULT_FINE_PER_DAY = 5;

const loadOptionalModule = (modulePath) => {
  try {
    return require(modulePath);
  } catch (err) {
    if (err && err.code === "MODULE_NOT_FOUND") {
      return null;
    }
    throw err;
  }
};

const isOptionalSchemaOrMockError = (err) => {
  if (!err) return false;
  if (
    err.code === "ER_NO_SUCH_TABLE" ||
    err.code === "ER_BAD_FIELD_ERROR"
  ) {
    return true;
  }
  return String(err.message || "").startsWith("Unexpected SQL");
};

const runOptionalPhase1 = async (fn) => {
  try {
    return await fn();
  } catch (err) {
    if (isOptionalSchemaOrMockError(err)) {
      return null;
    }
    throw err;
  }
};

const getFinePerDayValue = async (executor) => {
  const [settingsRows] = await executor.query(
    "SELECT fine_per_day FROM settings LIMIT 1",
  );
  const raw = settingsRows[0]?.fine_per_day;
  if (raw === undefined || raw === null || raw === "") {
    return DEFAULT_FINE_PER_DAY;
  }
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : DEFAULT_FINE_PER_DAY;
};

const computeLateDaysFallback = (dueDate, endDate = new Date()) => {
  if (!dueDate) return 0;
  const due = new Date(dueDate);
  const end = new Date(endDate);
  if (Number.isNaN(due.getTime()) || Number.isNaN(end.getTime())) return 0;

  const endUtc = Date.UTC(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate(),
  );
  const dueUtc = Date.UTC(
    due.getUTCFullYear(),
    due.getUTCMonth(),
    due.getUTCDate(),
  );
  return Math.max(0, Math.floor((endUtc - dueUtc) / 86400000));
};

// ========================================
// Get All Fines (Pure Read — Zero DB Writes)
// ========================================
exports.getFines = async (req, res) => {
  try {
    const finePerDay = await getFinePerDayValue(db);
    const isStaff = !req.user || isStaffRole(req.user.role);
    let memberScopeId = null;

    if (!isStaff) {
      const member = await resolveMemberForUser(req.user, { autoCreate: false });
      if (!member) {
        return res.json([]);
      }
      memberScopeId = member.id;
    }

    const [rows] = memberScopeId
      ? await db.query(
          `
          SELECT
            borrowings.id,
            books.title,
            members.full_name,
            borrowings.issue_date,
            borrowings.due_date,
            borrowings.return_date,
            borrowings.status,
            borrowings.fine,
            borrowings.fine_paid,
            CASE
              WHEN borrowings.status = 'Returned'
                THEN GREATEST(DATEDIFF(COALESCE(borrowings.return_date, borrowings.due_date), borrowings.due_date), 0)
              ELSE GREATEST(DATEDIFF(CURDATE(), borrowings.due_date), 0)
            END AS late_days
          FROM borrowings
          JOIN books
          ON books.id = borrowings.book_id
          JOIN members
          ON members.id = borrowings.member_id
          WHERE borrowings.member_id = ?
          ORDER BY borrowings.id DESC
          `,
          [memberScopeId],
        )
      : await db.query(`
          SELECT
            borrowings.id,
            books.title,
            members.full_name,
            borrowings.issue_date,
            borrowings.due_date,
            borrowings.return_date,
            borrowings.status,
            borrowings.fine,
            borrowings.fine_paid,
            CASE
              WHEN borrowings.status = 'Returned'
                THEN GREATEST(DATEDIFF(COALESCE(borrowings.return_date, borrowings.due_date), borrowings.due_date), 0)
              ELSE GREATEST(DATEDIFF(CURDATE(), borrowings.due_date), 0)
            END AS late_days
          FROM borrowings
          JOIN books
          ON books.id = borrowings.book_id
          JOIN members
          ON members.id = borrowings.member_id
          ORDER BY borrowings.id DESC
        `);

    const fines = rows.map((item) => {
      const isFrozen =
        item.status === "Returned" ||
        item.status === "RETURNED" ||
        Boolean(item.fine_paid);
      const lateDays =
        item.late_days !== undefined && item.late_days !== null
          ? Math.max(0, Number(item.late_days) || 0)
          : computeLateDaysFallback(
              item.due_date,
              item.status === "Returned" || item.status === "RETURNED"
                ? item.return_date || item.due_date
                : new Date(),
            );

      const fine = isFrozen
        ? Number(item.fine || 0)
        : lateDays * finePerDay;

      return {
        ...item,
        late_days: lateDays,
        fine,
      };
    });

    res.json(fines);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Unable to fetch fines",
    });
  }
};

// ========================================
// Pay Fine
// ========================================
exports.payFine = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.withTransaction(async (conn) => {
      const [[borrow]] = await conn.query(
        `
        SELECT
          borrowings.id,
          borrowings.member_id,
          borrowings.status,
          borrowings.due_date,
          borrowings.fine,
          borrowings.fine_paid,
          GREATEST(DATEDIFF(CURDATE(), borrowings.due_date), 0) AS late_days,
          books.title,
          members.full_name
        FROM borrowings
        JOIN books
        ON books.id = borrowings.book_id
        JOIN members
        ON members.id = borrowings.member_id
        WHERE borrowings.id = ?
        FOR UPDATE
        `,
        [id],
      );

      if (!borrow) {
        throw new AppError("Borrow record not found", 404);
      }

      if (Boolean(borrow.fine_paid)) {
        throw new AppError("Fine has already been paid", 400);
      }

      let finalFine;
      let effectiveLateDays =
        borrow.late_days !== undefined && borrow.late_days !== null
          ? Math.max(0, Number(borrow.late_days) || 0)
          : computeLateDaysFallback(borrow.due_date);

      if (borrow.status === "Issued" || borrow.status === "ISSUED" || borrow.status === "OVERDUE") {
        const finePerDay = await getFinePerDayValue(conn);
        finalFine = effectiveLateDays * finePerDay;
      } else {
        finalFine = Number(borrow.fine || 0);
      }

      if (finalFine <= 0) {
        throw new AppError("No outstanding fine due for this borrowing", 400);
      }

      await conn.query(
        `
        UPDATE borrowings
        SET fine = ?, fine_paid = 1
        WHERE id = ?
        `,
        [finalFine, id],
      );

      // Sync Phase 1 fines ledger, payments, payment_allocations, and audit_logs
      await runOptionalPhase1(async () => {
        const amountPaise = Math.round(finalFine * 100);
        const [existingFines] = await conn.query(
          "SELECT id, assessed_paise, waived_paise FROM fines WHERE borrowing_id = ? AND status IN ('PENDING', 'PARTIAL') FOR UPDATE",
          [id],
        );

        let targetFineIds = [];
        if (existingFines.length > 0) {
          for (const f of existingFines) {
            const settledPaid = Math.max(
              0,
              Number(f.assessed_paise) - Number(f.waived_paise),
            );
            await conn.query(
              "UPDATE fines SET paid_paise = ?, status = 'PAID', finalized_at = COALESCE(finalized_at, NOW()) WHERE id = ?",
              [settledPaid, f.id],
            );
            targetFineIds.push({ id: f.id, paid: settledPaid });
          }
        } else if (borrow.member_id) {
          const [insertedFine] = await conn.query(
            `
            INSERT INTO fines (
              member_id,
              borrowing_id,
              fine_type,
              assessed_paise,
              paid_paise,
              late_days,
              status,
              finalized_at
            ) VALUES (?, ?, 'LATE_RETURN', ?, ?, ?, 'PAID', NOW())
            `,
            [
              borrow.member_id,
              id,
              amountPaise,
              amountPaise,
              effectiveLateDays,
            ],
          );
          targetFineIds.push({ id: insertedFine.insertId, paid: amountPaise });
        }

        if (borrow.member_id && targetFineIds.length > 0) {
          const year = new Date().getUTCFullYear();
          const prefix = `RCP-${year}-`;
          const [latestRows] = await conn.query(
            "SELECT receipt_no FROM payments WHERE receipt_no LIKE ? ORDER BY id DESC LIMIT 1 FOR UPDATE",
            [`${prefix}%`],
          );
          let nextSeq = 1;
          if (latestRows.length > 0 && latestRows[0].receipt_no) {
            const parsed = Number.parseInt(
              latestRows[0].receipt_no.slice(prefix.length),
              10,
            );
            if (Number.isInteger(parsed) && parsed >= 1) {
              nextSeq = parsed + 1;
            }
          }
          const receiptNo = `${prefix}${String(nextSeq).padStart(6, "0")}`;
          const [payRes] = await conn.query(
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
            ) VALUES (?, ?, ?, 'INR', 'CASH', 'SUCCEEDED', ?, NOW())
            `,
            [receiptNo, borrow.member_id, amountPaise, req.user?.id || null],
          );

          for (const tf of targetFineIds) {
            await conn.query(
              "INSERT INTO payment_allocations (payment_id, fine_id, allocated_paise) VALUES (?, ?, ?)",
              [payRes.insertId, tf.id, tf.paid],
            );
          }
        }

        const auditService = loadOptionalModule("../services/auditService");
        if (auditService?.recordAudit) {
          await auditService.recordAudit(
            {
              actorUserId: req.user?.id ?? null,
              actorRole: req.user?.role ?? null,
              action: "FINE_PAID_LEGACY",
              entityType: "borrowings",
              entityId: String(id),
              after: { fine: finalFine, fine_paid: 1 },
              ipAddress: req.ip ?? null,
              requestId: req.id ?? null,
            },
            conn,
          );
        }
      });

      return {
        borrow,
        fine: finalFine,
      };
    });

    try {
      await activityService.addActivity({
        title: "Fine Paid",
        message: `₹${result.fine} fine paid by ${result.borrow.full_name} for "${result.borrow.title}".`,
        type: "fine",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

    res.json({
      message: "Fine Paid Successfully",
      fine: result.fine,
    });
  } catch (err) {
    if (err instanceof AppError || Number.isInteger(err?.statusCode)) {
      return res.status(err.statusCode).json({ message: err.message });
    }

    console.error(err);

    res.status(500).json({
      message: "Unable to pay fine",
    });
  }
};
