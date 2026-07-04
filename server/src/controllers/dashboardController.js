const db = require("../config/db");

exports.getDashboard = async (req, res) => {
  try {
    const [[books]] = await db.query("SELECT COUNT(*) totalBooks FROM books");

    const [[members]] = await db.query(
      "SELECT COUNT(*) totalMembers FROM members",
    );

    const [[issued]] = await db.query(
      "SELECT COUNT(*) issuedBooks FROM borrowings WHERE status='Issued'",
    );

    const [[overdue]] = await db.query(
      `
      SELECT COUNT(*) overdueBooks
      FROM borrowings
      WHERE status='Issued'
      AND due_date < CURDATE()
      `,
    );

    const [recentBooks] = await db.query(
      `
      SELECT title,author
      FROM books
      ORDER BY id DESC
      LIMIT 5
      `,
    );

    const [recentMembers] = await db.query(
      `
      SELECT full_name,membership_type
      FROM members
      ORDER BY id DESC
      LIMIT 5
      `,
    );

    const [recentBorrowings] = await db.query(
      `
      SELECT
      books.title,
      members.full_name,
      borrowings.status

      FROM borrowings

      JOIN books
      ON books.id=borrowings.book_id

      JOIN members
      ON members.id=borrowings.member_id

      ORDER BY borrowings.id DESC

      LIMIT 5
      `,
    );

    res.json({
      totalBooks: books.totalBooks,
      totalMembers: members.totalMembers,
      issuedBooks: issued.issuedBooks,
      overdueBooks: overdue.overdueBooks,

      recentBooks,
      recentMembers,
      recentBorrowings,
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Dashboard Error",
    });
  }
};
