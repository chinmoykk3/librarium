const db = require("../config/db");
const activityService = require("../services/activityService");

// ===============================
// Get All Books
// ===============================
exports.getBooks = async (req, res) => {
  try {
    const [books] = await db.query("SELECT * FROM books ORDER BY id DESC");

    res.json(books);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to fetch books",
    });
  }
};

// ===============================
// Get Single Book
// ===============================
exports.getBook = async (req, res) => {
  try {
    const { id } = req.params;

    const [book] = await db.query("SELECT * FROM books WHERE id=?", [id]);

    if (book.length === 0) {
      return res.status(404).json({
        message: "Book not found",
      });
    }

    res.json(book[0]);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to fetch book",
    });
  }
};

// ===============================
// Add Book
// ===============================
exports.addBook = async (req, res) => {
  try {
    const { title, author, category, isbn, quantity, published_year } =
      req.body;

    const image = req.file ? req.file.filename : null;

    await db.query(
      `
      INSERT INTO books
      (
        title,
        author,
        category,
        isbn,
        quantity,
        available,
        published_year,
        image
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        title,
        author,
        category,
        isbn,
        quantity,
        quantity,
        published_year,
        image,
      ],
    );

    // Activity
    await activityService.addActivity({
      title: "Book Added",
      message: `${title} was added to the library.`,
      type: "book",
    });

    res.json({
      message: "Book Added Successfully",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to add book",
    });
  }
};

// ===============================
// Update Book
// ===============================
exports.updateBook = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      title,
      author,
      category,
      isbn,
      quantity,
      available,
      published_year,
    } = req.body;

    if (req.file) {
      await db.query(
        `
        UPDATE books SET
        title=?,
        author=?,
        category=?,
        isbn=?,
        quantity=?,
        available=?,
        published_year=?,
        image=?
        WHERE id=?
        `,
        [
          title,
          author,
          category,
          isbn,
          quantity,
          available,
          published_year,
          req.file.filename,
          id,
        ],
      );
    } else {
      await db.query(
        `
        UPDATE books SET
        title=?,
        author=?,
        category=?,
        isbn=?,
        quantity=?,
        available=?,
        published_year=?
        WHERE id=?
        `,
        [
          title,
          author,
          category,
          isbn,
          quantity,
          available,
          published_year,
          id,
        ],
      );
    }

    // Activity
    await activityService.addActivity({
      title: "Book Updated",
      message: `${title} was updated.`,
      type: "book",
    });

    res.json({
      message: "Book Updated Successfully",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Update Failed",
    });
  }
};

// ===============================
// Delete Book
// ===============================
exports.deleteBook = async (req, res) => {
  try {
    const { id } = req.params;

    // Check borrowing history
    const [[borrow]] = await db.query(
      "SELECT COUNT(*) AS total FROM borrowings WHERE book_id=?",
      [id],
    );

    if (borrow.total > 0) {
      return res.status(400).json({
        message: "Cannot delete this book because it has borrowing history.",
      });
    }

    // Get book title before deleting
    const [[book]] = await db.query("SELECT title FROM books WHERE id=?", [id]);

    await db.query("DELETE FROM books WHERE id=?", [id]);

    // Activity
    await activityService.addActivity({
      title: "Book Deleted",
      message: `${book?.title || "Book"} was removed from the library.`,
      type: "book",
    });

    res.json({
      message: "Book Deleted Successfully",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Delete Failed",
    });
  }
};
