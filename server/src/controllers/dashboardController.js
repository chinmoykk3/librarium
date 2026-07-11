const db = require("../config/db");

exports.getDashboard = async (req, res) => {
  try {
    // ===============================
    // Dashboard Statistics
    // ===============================

    const [[books]] = await db.query(
      "SELECT COUNT(*) AS totalBooks FROM books",
    );

    const [[members]] = await db.query(
      "SELECT COUNT(*) AS totalMembers FROM members",
    );

    const [[issued]] = await db.query(
      "SELECT COUNT(*) AS issuedBooks FROM borrowings WHERE status='Issued'",
    );

    const [[overdue]] = await db.query(`
      SELECT COUNT(*) AS overdueBooks
      FROM borrowings
      WHERE status='Issued'
      AND due_date < CURDATE()
    `);

    // ===============================
    // Recent Books
    // ===============================

    const [recentBooks] = await db.query(`
      SELECT title, author
      FROM books
      ORDER BY id DESC
      LIMIT 5
    `);

    // ===============================
    // Recent Members
    // ===============================

    const [recentMembers] = await db.query(`
      SELECT full_name, membership_type
      FROM members
      ORDER BY id DESC
      LIMIT 5
    `);

    // ===============================
    // Recent Borrowings
    // ===============================

    const [recentBorrowings] = await db.query(`
      SELECT
        books.title,
        members.full_name,
        borrowings.status
      FROM borrowings
      JOIN books
        ON books.id = borrowings.book_id
      JOIN members
        ON members.id = borrowings.member_id
      ORDER BY borrowings.id DESC
      LIMIT 5
    `);

    const [mostBorrowedBooks] = await db.query(`
  SELECT
    books.title,
    COUNT(borrowings.id) AS totalBorrowed
  FROM borrowings
  JOIN books
    ON books.id = borrowings.book_id
  GROUP BY books.id
  ORDER BY totalBorrowed DESC
  LIMIT 5
`);

    const [overdueList] = await db.query(`
SELECT
books.title,
members.full_name,
DATEDIFF(CURDATE(), borrowings.due_date) AS overdueDays

FROM borrowings

JOIN books
ON books.id = borrowings.book_id

JOIN members
ON members.id = borrowings.member_id

WHERE borrowings.status='Issued'
AND borrowings.due_date < CURDATE()
`);
    // ===============================
    // Monthly Borrowings
    // ===============================

    const [monthlyBorrowings] = await db.query(`
      SELECT
        MONTHNAME(issue_date) AS month,
        COUNT(*) AS total
      FROM borrowings
      GROUP BY MONTH(issue_date), MONTHNAME(issue_date)
      ORDER BY MONTH(issue_date)
    `);

    // ===============================
    // Books by Category
    // ===============================

    const [booksByCategory] = await db.query(`
     SELECT
      category,
      COUNT(*) AS total
      FROM books
      GROUP BY category
      ORDER BY total DESC
      LIMIT 8;
    `);

    // ===============================
    // Response
    // ===============================

    res.json({
      totalBooks: books.totalBooks,
      totalMembers: members.totalMembers,
      issuedBooks: issued.issuedBooks,
      overdueBooks: overdue.overdueBooks,

      recentBooks,
      recentMembers,
      recentBorrowings,

      mostBorrowedBooks,
      overdueList,

      monthlyBorrowings,
      booksByCategory,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Dashboard Error",
    });
  }
};
