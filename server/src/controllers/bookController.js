const db = require("../config/db");

// ===============================
// Get All Books
// ===============================
exports.getBooks = async (req, res) => {
  try {
    const [books] = await db.query(
      "SELECT * FROM books ORDER BY id DESC"
    );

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

    const [book] = await db.query(
      "SELECT * FROM books WHERE id=?",
      [id]
    );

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
    const {
      title,
      author,
      category,
      isbn,
      quantity,
      published_year,
    } = req.body;

    const image = req.file
      ? req.file.filename
      : null;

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
      VALUES
      (?, ?, ?, ?, ?, ?, ?, ?)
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
      ]
    );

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
        ]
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
        ]
      );
    }

    res.json({
      message: "Book Updated",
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

    await db.query(
      "DELETE FROM books WHERE id=?",
      [id]
    );

    res.json({
      message: "Book Deleted",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Delete Failed",
    });
  }
};