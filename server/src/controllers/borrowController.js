const db = require("../config/db");
const activityService = require("../services/activityService");
const { AppError } = require("../middleware/errorHandler");

const DEFAULT_BORROW_DAYS = 7;
const DEFAULT_MAX_BOOKS = 3;
const DEFAULT_FINE_PER_DAY = 5;

const getPositiveSetting = (value, fallback) => {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
};

const getNonNegativeSetting = (value, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
};

const calculateLateDays = (borrow) => {
  if (borrow.late_days !== undefined && borrow.late_days !== null) {
    return Math.max(0, Number(borrow.late_days) || 0);
  }

  if (!borrow.due_date) return 0;

  const due = new Date(borrow.due_date);
  if (Number.isNaN(due.getTime())) return 0;

  const today = new Date();
  const todayUtc = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  const dueUtc = Date.UTC(
    due.getUTCFullYear(),
    due.getUTCMonth(),
    due.getUTCDate(),
  );

  return Math.max(0, Math.floor((todayUtc - dueUtc) / 86400000));
};

// =============================
// Get All Borrowings
// =============================
exports.getBorrowings = async (req, res) => {
  try {
    const [borrowings] = await db.query(`
      SELECT
        borrowings.*,
        books.title,
        members.full_name
      FROM borrowings
      JOIN books
      ON borrowings.book_id = books.id
      JOIN members
      ON borrowings.member_id = members.id
      ORDER BY borrowings.id DESC
    `);

    res.json(borrowings);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to fetch borrowings",
    });
  }
};

// =============================
// Issue Book
// =============================
exports.issueBook = async (req, res) => {
  try {
    const { member_id, book_id } = req.body || {};

    if (!member_id || !book_id) {
      return res.status(400).json({
        message: "member_id and book_id are required",
      });
    }

    const result = await db.withTransaction(async (conn) => {
      // Lock book row to prevent concurrent over-issuance
      const [[book]] = await conn.query(
        `
        SELECT id, title, available
        FROM books
        WHERE id=?
        FOR UPDATE
        `,
        [book_id],
      );

      if (!book) {
        throw new AppError("Book not found", 404);
      }

      if (Number(book.available) <= 0) {
        throw new AppError("Book is not available", 400);
      }

      // Lock member row and verify existence
      const [[member]] = await conn.query(
        `
        SELECT id, full_name
        FROM members
        WHERE id=?
        FOR UPDATE
        `,
        [member_id],
      );

      if (!member) {
        throw new AppError("Member not found", 404);
      }

      // Read loan policy from settings
      const [settingsRows] = await conn.query(
        "SELECT borrow_days, max_books FROM settings LIMIT 1",
      );
      const settings = settingsRows[0] || {};
      const borrowDays = getPositiveSetting(
        settings.borrow_days,
        DEFAULT_BORROW_DAYS,
      );
      const maxBooks = getPositiveSetting(
        settings.max_books,
        DEFAULT_MAX_BOOKS,
      );

      // Enforce per-member active borrowing limit
      const [[activeCount]] = await conn.query(
        `
        SELECT COUNT(*) AS total
        FROM borrowings
        WHERE member_id=? AND status='Issued'
        `,
        [member_id],
      );

      if (Number(activeCount?.total || 0) >= maxBooks) {
        throw new AppError(
          `Member has reached the maximum borrowing limit of ${maxBooks} books`,
          400,
        );
      }

      const issueDate = new Date();
      const dueDate = new Date(issueDate);
      dueDate.setDate(dueDate.getDate() + borrowDays);

      const [insertResult] = await conn.query(
        `
        INSERT INTO borrowings
        (
          member_id,
          book_id,
          issue_date,
          due_date,
          status
        )
        VALUES (?, ?, ?, ?, 'Issued')
        `,
        [member_id, book_id, issueDate, dueDate],
      );

      await conn.query(
        `
        UPDATE books
        SET available = available - 1
        WHERE id=?
        `,
        [book_id],
      );

      return {
        book,
        member,
        borrowingId: insertResult?.insertId,
        dueDate,
      };
    });

    try {
      await activityService.addActivity({
        title: "Book Issued",
        message: `"${result.book.title}" issued to ${result.member.full_name}.`,
        type: "borrow",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

    res.status(201).json({
      message: "Book Issued Successfully",
      id: result.borrowingId,
      due_date: result.dueDate,
    });
  } catch (err) {
    if (err instanceof AppError || Number.isInteger(err?.statusCode)) {
      return res.status(err.statusCode).json({ message: err.message });
    }

    console.error(err);

    res.status(500).json({
      message: "Issue Failed",
    });
  }
};

// =============================
// Return Book
// =============================
exports.returnBook = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.withTransaction(async (conn) => {
      const [[borrow]] = await conn.query(
        `
        SELECT
          borrowings.*,
          books.title,
          members.full_name,
          GREATEST(DATEDIFF(CURDATE(), borrowings.due_date), 0) AS late_days
        FROM borrowings
        JOIN books
        ON borrowings.book_id = books.id
        JOIN members
        ON borrowings.member_id = members.id
        WHERE borrowings.id=?
        FOR UPDATE
        `,
        [id],
      );

      if (!borrow) {
        throw new AppError("Borrow record not found", 404);
      }

      if (borrow.status === "Returned") {
        throw new AppError("Book already returned", 400);
      }

      const [settingsRows] = await conn.query(
        "SELECT fine_per_day FROM settings LIMIT 1",
      );
      const finePerDay = getNonNegativeSetting(
        settingsRows[0]?.fine_per_day,
        DEFAULT_FINE_PER_DAY,
      );

      const lateDays = calculateLateDays(borrow);
      const frozenFine = borrow.fine_paid
        ? Number(borrow.fine || 0)
        : lateDays * finePerDay;

      await conn.query(
        `
        UPDATE borrowings
        SET
          status='Returned',
          return_date=CURDATE(),
          fine=?
        WHERE id=?
        `,
        [frozenFine, id],
      );

      await conn.query(
        `
        UPDATE books
        SET available = available + 1
        WHERE id=?
        `,
        [borrow.book_id],
      );

      return {
        borrow,
        fine: frozenFine,
      };
    });

    try {
      await activityService.addActivity({
        title: "Book Returned",
        message: `"${result.borrow.title}" returned by ${result.borrow.full_name}.`,
        type: "borrow",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

    res.json({
      message: "Book Returned Successfully",
      fine: result.fine,
    });
  } catch (err) {
    if (err instanceof AppError || Number.isInteger(err?.statusCode)) {
      return res.status(err.statusCode).json({ message: err.message });
    }

    console.error(err);

    res.status(500).json({
      message: "Return Failed",
    });
  }
};
