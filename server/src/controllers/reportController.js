const db = require("../config/db");

// ============================
// Books Report
// ============================
exports.getBooksReport = async (req, res) => {
  try {
    const [books] = await db.query(`
      SELECT
        title,
        author,
        category,
        quantity,
        available
      FROM books
      ORDER BY title
    `);

    res.json(books);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      message: "Failed to fetch books report",
    });
  }
};

// ============================
// Members Report
// ============================
exports.getMembersReport = async (req, res) => {
  try {
    const [members] = await db.query(`
      SELECT
        full_name,
        email,
        phone,
        membership_type,
        join_date
      FROM members
      ORDER BY full_name
    `);

    res.json(members);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      message: "Failed to fetch members report",
    });
  }
};

// ============================
// Borrowings Report
// ============================
exports.getBorrowingsReport = async (req, res) => {
  try {
    const [borrowings] = await db.query(`
      SELECT
        books.title,
        members.full_name,
        borrowings.issue_date,
        borrowings.due_date,
        borrowings.return_date,
        borrowings.status
      FROM borrowings
      JOIN books
        ON books.id = borrowings.book_id
      JOIN members
        ON members.id = borrowings.member_id
      ORDER BY borrowings.id DESC
    `);

    res.json(borrowings);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      message: "Failed to fetch borrowings report",
    });
  }
};
