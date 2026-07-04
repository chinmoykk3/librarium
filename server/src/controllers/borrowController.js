const db = require("../config/db");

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
    const { member_id, book_id } = req.body;

    // Check available copies
    const [[book]] = await db.query("SELECT available FROM books WHERE id=?", [
      book_id,
    ]);

    if (!book) {
      return res.status(404).json({
        message: "Book not found",
      });
    }

    if (book.available <= 0) {
      return res.status(400).json({
        message: "Book is not available",
      });
    }

    // Today's date
    const issueDate = new Date();

    // Due after 7 days
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);

    await db.query(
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

    await db.query(
      `
      UPDATE books
      SET available = available - 1
      WHERE id=?
      `,
      [book_id],
    );

    res.json({
      message: "Book Issued Successfully",
    });
  } catch (err) {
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

    const [[borrow]] = await db.query("SELECT * FROM borrowings WHERE id=?", [
      id,
    ]);

    if (!borrow) {
      return res.status(404).json({
        message: "Borrow record not found",
      });
    }

    if (borrow.status === "Returned") {
      return res.status(400).json({
        message: "Book already returned",
      });
    }

    // Update borrowing
    await db.query(
      `
      UPDATE borrowings
      SET
      status='Returned',
      return_date=CURDATE()
      WHERE id=?
      `,
      [id],
    );

    // Increase available books
    await db.query(
      `
      UPDATE books
      SET available = available + 1
      WHERE id=?
      `,
      [borrow.book_id],
    );

    res.json({
      message: "Book Returned Successfully",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Return Failed",
    });
  }
};
