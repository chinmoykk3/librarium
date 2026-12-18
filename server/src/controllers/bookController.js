const fs = require("fs");
const db = require("../config/db");
const activityService = require("../services/activityService");
const { recordAudit } = require("../services/auditService");
const isbnUtil = require("../utils/isbn");
const {
  generateUlid,
  generateUniqueBarcode,
} = require("../modules/catalog/catalog.service");
const { AppError } = require("../middleware/errorHandler");

const removeUploadedFile = (file) => {
  if (!file?.path) return;
  fs.unlink(file.path, () => {});
};

const parseNonNegativeInt = (value, fieldName) => {
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new AppError(`${fieldName} is required`, 400);
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new AppError(`${fieldName} must be an integer >= 0`, 400);
  }

  return parsed;
};

const parseOptionalPublishedYear = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }

  const year = Number(value);
  if (!Number.isInteger(year) || year < 0) {
    throw new AppError("Published year must be a valid non-negative integer", 400);
  }

  return year;
};

const deriveIsbnFields = (rawIsbn) => {
  if (!rawIsbn) return { isbn: null, isbn_10: null, isbn_13: null };
  try {
    const res = isbnUtil.validateIsbn(rawIsbn);
    if (res?.valid) {
      return {
        isbn: res.isbn13 || res.isbn10 || res.normalized || rawIsbn,
        isbn_10: res.isbn10 || null,
        isbn_13: res.isbn13 || null,
      };
    }
  } catch {
    // Preserve raw ISBN string for legacy compatibility if non-standard
  }
  return { isbn: rawIsbn, isbn_10: null, isbn_13: null };
};

const validateBookPayload = (
  body,
  { requireAvailable = false, fallbackAvailable = null } = {},
) => {
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) {
    throw new AppError("Book title is required", 400);
  }

  const author = typeof body?.author === "string" ? body.author.trim() : "";
  if (!author) {
    throw new AppError("Book author is required", 400);
  }

  const category =
    body.category !== undefined &&
    body.category !== null &&
    String(body.category).trim() !== ""
      ? String(body.category).trim()
      : null;

  const rawIsbn =
    body.isbn !== undefined &&
    body.isbn !== null &&
    String(body.isbn).trim() !== ""
      ? String(body.isbn).trim()
      : null;

  const { isbn, isbn_10, isbn_13 } = deriveIsbnFields(rawIsbn);

  const quantity = parseNonNegativeInt(body.quantity, "Quantity");

  let available;
  if (
    body.available !== undefined &&
    body.available !== null &&
    String(body.available).trim() !== ""
  ) {
    available = parseNonNegativeInt(body.available, "Available copies");
  } else if (requireAvailable && fallbackAvailable !== null) {
    available = fallbackAvailable;
  } else {
    available = quantity;
  }

  if (available < 0 || available > quantity) {
    throw new AppError(
      "Available copies must be between 0 and total quantity",
      400,
    );
  }

  const published_year = parseOptionalPublishedYear(body.published_year);

  return {
    title,
    author,
    category,
    isbn,
    isbn_10,
    isbn_13,
    quantity,
    available,
    published_year,
  };
};

// ===============================
// Get All Books
// ===============================
exports.getBooks = async (req, res) => {
  try {
    const [books] = await db.query("SELECT * FROM books ORDER BY id DESC");

    res.json(books.filter((b) => !b.deleted_at));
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

    if (book.length === 0 || book[0].deleted_at) {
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
      isbn_10,
      isbn_13,
      quantity,
      available,
      published_year,
    } = validateBookPayload(req.body);

    const image = req.file ? req.file.filename : null;
    const publicId = generateUlid();
    const branchId = req.body?.branch_id ? Number(req.body.branch_id) : 1;

    const created = await db.withTransaction(async (conn) => {
      const [result] = await conn.query(
        `
        INSERT INTO books
        (
          public_id,
          title,
          author,
          category,
          isbn,
          isbn_10,
          isbn_13,
          quantity,
          available,
          published_year,
          image
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          publicId,
          title,
          author,
          category,
          isbn,
          isbn_10,
          isbn_13,
          quantity,
          available,
          published_year,
          image,
        ],
      );

      const bookId = result?.insertId;

      if (bookId && quantity > 0) {
        for (let i = 1; i <= quantity; i += 1) {
          const status = i <= available ? "AVAILABLE" : "ISSUED";
          const barcode = await generateUniqueBarcode(conn, bookId, i);
          await conn.query(
            `
            INSERT INTO book_copies (
              book_id,
              branch_id,
              barcode,
              condition_grade,
              status
            ) VALUES (?, ?, ?, 'GOOD', ?)
            `,
            [bookId, branchId, barcode, status],
          );
        }
      }

      try {
        await recordAudit(
          {
            actorUserId: req.user?.id ?? null,
            actorRole: req.user?.role ?? null,
            action: "BOOK_CREATED",
            entityType: "books",
            entityId: String(bookId),
            after: {
              id: bookId,
              public_id: publicId,
              title,
              author,
              category,
              isbn,
              quantity,
              available,
              published_year,
              image,
            },
            ipAddress: req.ip ?? null,
            requestId: req.id ?? null,
          },
          conn,
        );
      } catch (auditErr) {
        console.error(auditErr);
      }

      return { id: bookId, public_id: publicId };
    });

    try {
      await activityService.addActivity({
        title: "Book Added",
        message: `${title} was added to the library.`,
        type: "book",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

    res.status(201).json({
      message: "Book Added Successfully",
      id: created.id,
      public_id: created.public_id,
    });
  } catch (err) {
    removeUploadedFile(req.file);

    if (err instanceof AppError || Number.isInteger(err?.statusCode)) {
      return res.status(err.statusCode).json({ message: err.message });
    }

    if (err?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "A book with this ISBN already exists",
      });
    }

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

    const [existingRows] = await db.query(
      "SELECT * FROM books WHERE id=?",
      [id],
    );

    if (existingRows.length === 0 || existingRows[0].deleted_at) {
      removeUploadedFile(req.file);
      return res.status(404).json({
        message: "Book not found",
      });
    }

    const existing = existingRows[0];
    const {
      title,
      author,
      category,
      isbn,
      isbn_10,
      isbn_13,
      quantity,
      available,
      published_year,
    } = validateBookPayload(req.body, {
      requireAvailable: true,
      fallbackAvailable: Number(existing.available ?? 0),
    });

    if (req.file) {
      await db.query(
        `
        UPDATE books SET
        title=?,
        author=?,
        category=?,
        isbn=?,
        isbn_10=?,
        isbn_13=?,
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
          isbn_10,
          isbn_13,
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
        isbn_10=?,
        isbn_13=?,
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
          isbn_10,
          isbn_13,
          quantity,
          available,
          published_year,
          id,
        ],
      );
    }

    try {
      await recordAudit({
        actorUserId: req.user?.id ?? null,
        actorRole: req.user?.role ?? null,
        action: "BOOK_UPDATED",
        entityType: "books",
        entityId: String(id),
        before: existing,
        after: {
          id: Number(id),
          title,
          author,
          category,
          isbn,
          quantity,
          available,
          published_year,
        },
        ipAddress: req.ip ?? null,
        requestId: req.id ?? null,
      });
    } catch (auditErr) {
      console.error(auditErr);
    }

    try {
      await activityService.addActivity({
        title: "Book Updated",
        message: `${title} was updated.`,
        type: "book",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

    res.json({
      message: "Book Updated Successfully",
    });
  } catch (err) {
    removeUploadedFile(req.file);

    if (err instanceof AppError || Number.isInteger(err?.statusCode)) {
      return res.status(err.statusCode).json({ message: err.message });
    }

    if (err?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "A book with this ISBN already exists",
      });
    }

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

    const [[book]] = await db.query("SELECT id, title FROM books WHERE id=?", [
      id,
    ]);

    if (!book) {
      return res.status(404).json({
        message: "Book not found",
      });
    }

    const [[borrow]] = await db.query(
      "SELECT COUNT(*) AS total FROM borrowings WHERE book_id=?",
      [id],
    );

    if (Number(borrow?.total || 0) > 0) {
      return res.status(400).json({
        message: "Cannot delete this book because it has borrowing history.",
      });
    }

    await db.query("DELETE FROM books WHERE id=?", [id]);

    try {
      await recordAudit({
        actorUserId: req.user?.id ?? null,
        actorRole: req.user?.role ?? null,
        action: "BOOK_DELETED",
        entityType: "books",
        entityId: String(id),
        before: book,
        after: { deleted: true },
        ipAddress: req.ip ?? null,
        requestId: req.id ?? null,
      });
    } catch (auditErr) {
      console.error(auditErr);
    }

    try {
      await activityService.addActivity({
        title: "Book Deleted",
        message: `${book.title} was removed from the library.`,
        type: "book",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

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
