const db = require("../config/db");

// Get all borrowings
exports.getBorrowings = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        borrowings.*,
        books.title AS book_title,
        members.full_name AS member_name
      FROM borrowings
      JOIN books ON borrowings.book_id = books.id
      JOIN members ON borrowings.member_id = members.id
      ORDER BY borrowings.id DESC
    `);

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch borrowings" });
  }
};

// Placeholder
exports.issueBook = async (req, res) => {
  res.json({
    success: true,
    message: "Issue Book API - Coming Next"
  });
};

// Placeholder
exports.returnBook = async (req, res) => {
  res.json({
    success: true,
    message: "Return Book API - Coming Next"
  });
};