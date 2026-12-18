const db = require("../config/db");

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;
const DEFAULT_FINE_PER_DAY = 5;

const loadCsvSafe = () => {
  try {
    return require("../utils/csvSafe");
  } catch (err) {
    if (err && err.code === "MODULE_NOT_FOUND") {
      return null;
    }
    throw err;
  }
};

/**
 * Neutralize spreadsheet formula-injection payloads in CSV/Excel export cells.
 */
exports.sanitizeCell = (value) => {
  const csvSafe = loadCsvSafe();
  if (csvSafe?.sanitizeCsvCell) {
    return csvSafe.sanitizeCsvCell(value);
  }

  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  const str = String(value);
  return FORMULA_PREFIX_REGEX.test(str) ? `'${str}` : str;
};

/**
 * Sanitize every cell in an array or plain-object row for safe spreadsheet export.
 */
exports.sanitizeRow = (row) => {
  const csvSafe = loadCsvSafe();
  if (csvSafe?.sanitizeCsvRow) {
    return csvSafe.sanitizeCsvRow(row);
  }

  if (Array.isArray(row)) {
    return row.map((cell) => exports.sanitizeCell(cell));
  }

  if (row && typeof row === "object") {
    const sanitized = {};
    for (const [key, val] of Object.entries(row)) {
      sanitized[key] = exports.sanitizeCell(val);
    }
    return sanitized;
  }

  return exports.sanitizeCell(row);
};

/**
 * Aggregate summary KPIs, category distribution, and monthly circulation totals.
 */
exports.getSummaryReport = async () => {
  const [[books]] = await db.query("SELECT COUNT(*) AS totalBooks FROM books");
  const [[members]] = await db.query(
    "SELECT COUNT(*) AS totalMembers FROM members",
  );
  const [[issued]] = await db.query(
    "SELECT COUNT(*) AS issuedBooks FROM borrowings WHERE status IN ('Issued', 'ISSUED', 'OVERDUE')",
  );
  const [[returned]] = await db.query(
    "SELECT COUNT(*) AS returnedBooks FROM borrowings WHERE status IN ('Returned', 'RETURNED')",
  );
  const [[overdue]] = await db.query(`
    SELECT COUNT(*) AS overdueBooks
    FROM borrowings
    WHERE status IN ('Issued', 'ISSUED', 'OVERDUE')
      AND due_date < CURDATE()
  `);
  const [[categories]] = await db.query(
    "SELECT COUNT(DISTINCT category) AS totalCategories FROM books",
  );
  const [[unpaidFines]] = await db.query(`
    SELECT COALESCE(SUM(fine), 0) AS unpaidFinesTotal
    FROM borrowings
    WHERE fine > 0 AND COALESCE(fine_paid, 0) = 0
  `);

  const [categoryData] = await db.query(`
    SELECT category, COUNT(*) AS value
    FROM books
    GROUP BY category
    ORDER BY value DESC
  `);

  const [monthlyBorrowings] = await db.query(`
    SELECT
      DATE_FORMAT(issue_date, '%b') AS month,
      COUNT(*) AS total
    FROM borrowings
    GROUP BY
      YEAR(issue_date),
      MONTH(issue_date),
      DATE_FORMAT(issue_date, '%b')
    ORDER BY
      YEAR(issue_date),
      MONTH(issue_date)
  `);

  return {
    totalBooks: Number(books?.totalBooks || 0),
    totalMembers: Number(members?.totalMembers || 0),
    issuedBooks: Number(issued?.issuedBooks || 0),
    returnedBooks: Number(returned?.returnedBooks || 0),
    overdueBooks: Number(overdue?.overdueBooks || 0),
    totalCategories: Number(categories?.totalCategories || 0),
    unpaidFinesTotal: Number(unpaidFines?.unpaidFinesTotal || 0),
    categoryData,
    monthlyBorrowings,
  };
};

/**
 * Pure read-only overdue circulation report using configured fine_per_day.
 */
exports.getOverdueReport = async () => {
  const [settingsRows] = await db.query(
    "SELECT fine_per_day FROM settings LIMIT 1",
  );
  const rawRate = settingsRows[0]?.fine_per_day;
  const finePerDay =
    rawRate !== undefined &&
    rawRate !== null &&
    rawRate !== "" &&
    Number.isFinite(Number(rawRate)) &&
    Number(rawRate) >= 0
      ? Number(rawRate)
      : DEFAULT_FINE_PER_DAY;

  const [rows] = await db.query(
    `
    SELECT
      borrowings.id,
      books.title,
      members.full_name,
      members.email,
      borrowings.issue_date,
      borrowings.due_date,
      GREATEST(DATEDIFF(CURDATE(), borrowings.due_date), 0) AS late_days
    FROM borrowings
    JOIN books ON books.id = borrowings.book_id
    JOIN members ON members.id = borrowings.member_id
    WHERE borrowings.status IN ('Issued', 'ISSUED', 'OVERDUE')
      AND borrowings.due_date < CURDATE()
    ORDER BY borrowings.due_date ASC
  `,
  );

  return rows.map((row) => {
    const lateDays = Math.max(0, Number(row.late_days || 0));
    return {
      ...row,
      late_days: lateDays,
      accrued_fine: lateDays * finePerDay,
    };
  });
};
