const db = require("../config/db");
const activityService = require("../services/activityService");
const { AppError } = require("../middleware/errorHandler");

const DEFAULT_FINE_PER_DAY = 5;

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

    const [rows] = await db.query(`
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
      const isFrozen = item.status === "Returned" || Boolean(item.fine_paid);
      const lateDays =
        item.late_days !== undefined && item.late_days !== null
          ? Math.max(0, Number(item.late_days) || 0)
          : computeLateDaysFallback(
              item.due_date,
              item.status === "Returned"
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
      if (borrow.status === "Issued") {
        const finePerDay = await getFinePerDayValue(conn);
        const lateDays =
          borrow.late_days !== undefined && borrow.late_days !== null
            ? Math.max(0, Number(borrow.late_days) || 0)
            : computeLateDaysFallback(borrow.due_date);
        finalFine = lateDays * finePerDay;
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
