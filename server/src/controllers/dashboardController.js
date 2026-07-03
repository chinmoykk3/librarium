const db = require("../config/db");

exports.getDashboard = async (req, res) => {
  try {
    const [[books]] = await db.query(
      "SELECT COUNT(*) AS totalBooks FROM books"
    );

    const [[members]] = await db.query(
      "SELECT COUNT(*) AS totalMembers FROM members"
    );

    const [[issued]] = await db.query(
      "SELECT COUNT(*) AS issuedBooks FROM borrowings WHERE status='Issued'"
    );

    const [[due]] = await db.query(
      "SELECT COUNT(*) AS dueBooks FROM borrowings WHERE status='Issued' AND due_date < CURDATE()"
    );

    res.json({
      totalBooks: books.totalBooks,
      totalMembers: members.totalMembers,
      issuedBooks: issued.issuedBooks,
      dueBooks: due.dueBooks,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      message: "Dashboard Error",
    });
  }
};