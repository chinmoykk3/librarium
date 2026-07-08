const db = require("../config/db");

exports.getReports = async (req, res) => {
  try {
    const [[books]] = await db.query("SELECT COUNT(*) totalBooks FROM books");

    const [[members]] = await db.query(
      "SELECT COUNT(*) totalMembers FROM members",
    );

    const [[issued]] = await db.query(
      "SELECT COUNT(*) issuedBooks FROM borrowings WHERE status='Issued'",
    );

    const [[returned]] = await db.query(
      "SELECT COUNT(*) returnedBooks FROM borrowings WHERE status='Returned'",
    );

    const [[overdue]] = await db.query(`
      SELECT COUNT(*) overdueBooks
      FROM borrowings
      WHERE status='Issued'
      AND due_date < CURDATE()
    `);

    const [[categories]] = await db.query(
      "SELECT COUNT(DISTINCT category) totalCategories FROM books",
    );

    // Books by Category
    const [categoryData] = await db.query(`
      SELECT category, COUNT(*) value
      FROM books
      GROUP BY category
      ORDER BY value DESC
    `);

    // Borrowings Per Month
    const [monthlyBorrowings] = await db.query(`
SELECT
    DATE_FORMAT(issue_date,'%b') AS month,
    COUNT(*) AS total
FROM borrowings
GROUP BY
    YEAR(issue_date),
    MONTH(issue_date),
    DATE_FORMAT(issue_date,'%b')
ORDER BY
    YEAR(issue_date),
    MONTH(issue_date)
`);

    res.json({
      totalBooks: books.totalBooks,
      totalMembers: members.totalMembers,
      issuedBooks: issued.issuedBooks,
      returnedBooks: returned.returnedBooks,
      overdueBooks: overdue.overdueBooks,
      totalCategories: categories.totalCategories,

      categoryData,
      monthlyBorrowings,
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Failed to load reports",
    });
  }
};
