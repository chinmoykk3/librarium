const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const db = require("../../config/db");
const isbnUtil = require("../../utils/isbn");
const { recordAudit } = require("../../services/auditService");
const { AppError } = require("../../middleware/errorHandler");

const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

const ALLOWED_FORMATS = new Set([
  "HARDCOVER",
  "PAPERBACK",
  "REFERENCE",
  "PERIODICAL",
  "EBOOK",
  "AV",
]);

const ALLOWED_CONDITIONS = new Set([
  "NEW",
  "GOOD",
  "FAIR",
  "DAMAGED",
  "LOST",
  "WITHDRAWN",
]);

const ALLOWED_COPY_STATUSES = new Set([
  "AVAILABLE",
  "ISSUED",
  "RESERVED",
  "IN_TRANSIT",
  "MAINTENANCE",
  "LOST",
  "WITHDRAWN",
]);

const ALLOWED_SORT_MAP = {
  "created_at:desc": "b.created_at DESC, b.id DESC",
  "created_at:asc": "b.created_at ASC, b.id ASC",
  "id:desc": "b.id DESC",
  "id:asc": "b.id ASC",
  "title:asc": "b.title ASC, b.id ASC",
  "title:desc": "b.title DESC, b.id DESC",
  "published_year:desc": "b.published_year DESC, b.id DESC",
  "published_year:asc": "b.published_year ASC, b.id ASC",
};

const CITATION_FORMATS = new Set(["bibtex", "ris", "apa", "mla", "chicago"]);

/**
 * Generates a 26-character Crockford Base32 ULID string.
 * @returns {string}
 */
function generateUlid() {
  let time = Date.now();
  let timeChars = "";
  for (let i = 0; i < 10; i += 1) {
    timeChars = CROCKFORD_BASE32[time % 32] + timeChars;
    time = Math.floor(time / 32);
  }

  const randomBytes = crypto.randomBytes(10);
  let randChars = "";
  let buffer = 0;
  let bitsLeft = 0;
  for (const byte of randomBytes) {
    buffer = (buffer << 8) | byte;
    bitsLeft += 8;
    while (bitsLeft >= 5) {
      bitsLeft -= 5;
      randChars += CROCKFORD_BASE32[(buffer >> bitsLeft) & 31];
    }
  }
  return (timeChars + randChars).slice(0, 26);
}

/**
 * Escapes SQL LIKE special wildcard characters.
 * @param {string} value
 * @returns {string}
 */
function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, "\\$&");
}

/**
 * Parses positive pagination parameters with bounds.
 */
function parsePagination(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const rawLimit = Number.parseInt(query.limit, 10) || 20;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  const sortKey =
    typeof query.sort === "string" && ALLOWED_SORT_MAP[query.sort]
      ? query.sort
      : "id:desc";
  return {
    page,
    limit,
    offset,
    sortKey,
    orderBySql: ALLOWED_SORT_MAP[sortKey],
  };
}

/**
 * Normalizes and validates an optional ISBN string via utils/isbn.
 * Returns { isbn, isbn_10, isbn_13 }.
 */
function parseAndValidateIsbn(rawIsbn) {
  if (rawIsbn === undefined || rawIsbn === null || String(rawIsbn).trim() === "") {
    return { isbn: null, isbn_10: null, isbn_13: null };
  }

  const raw = String(rawIsbn).trim();
  const normalized =
    typeof isbnUtil.normalizeIsbn === "function"
      ? isbnUtil.normalizeIsbn(raw)
      : raw.replace(/[-\s]/g, "").toUpperCase();

  const validation =
    typeof isbnUtil.validateIsbn === "function"
      ? isbnUtil.validateIsbn(raw)
      : { valid: false };

  const isValid =
    typeof validation === "boolean" ? validation : Boolean(validation?.valid);

  if (!isValid) {
    throw new AppError(
      validation?.error || "Invalid ISBN-10 or ISBN-13 check digit/format",
      400,
      {
        code: "INVALID_ISBN",
        details: [{ field: "isbn", reason: validation?.error || "Must be a valid ISBN-10 or ISBN-13" }],
      }
    );
  }

  const resolvedNormalized = validation?.normalized || normalized;
  let isbn10 = validation?.isbn10 || null;
  let isbn13 = validation?.isbn13 || null;

  if (!isbn10 && resolvedNormalized && resolvedNormalized.length === 10) {
    isbn10 = resolvedNormalized;
  }
  if (!isbn13 && resolvedNormalized && resolvedNormalized.length === 13) {
    isbn13 = resolvedNormalized;
  }

  return {
    isbn: isbn13 || isbn10 || resolvedNormalized || raw,
    isbn_10: isbn10,
    isbn_13: isbn13,
  };
}

/**
 * Parses non-negative integer value.
 */
function parseNonNegativeInt(value, fieldName) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new AppError(`${fieldName} must be an integer >= 0`, 400, {
      code: "VALIDATION_ERROR",
    });
  }
  return parsed;
}

/**
 * Parses a boolean-like query parameter.
 */
function parseBoolFlag(value) {
  return value === true || value === "true" || value === "1" || value === 1;
}

/**
 * Builds the WHERE clause for catalog/OPAC searches.
 */
function buildBookFilterSql(query = {}) {
  const conditions = ["b.deleted_at IS NULL"];
  const params = [];

  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    conditions.push(
      `(b.title LIKE ? OR b.author LIKE ? OR b.isbn LIKE ? OR b.isbn_10 LIKE ? OR b.isbn_13 LIKE ? OR b.call_number LIKE ? OR b.category LIKE ?)`
    );
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const category =
    typeof query.category === "string" ? query.category.trim() : "";
  if (category) {
    conditions.push("b.category = ?");
    params.push(category);
  }

  const format = typeof query.format === "string" ? query.format.trim().toUpperCase() : "";
  if (format) {
    if (!ALLOWED_FORMATS.has(format)) {
      throw new AppError(`Invalid format filter: ${format}`, 400, {
        code: "INVALID_FORMAT",
      });
    }
    conditions.push("b.format = ?");
    params.push(format);
  }

  const branchId = query.branch_id ?? query.branchId;
  const parsedBranchId =
    branchId !== undefined && branchId !== null && String(branchId).trim() !== ""
      ? Number(branchId)
      : null;

  if (parsedBranchId !== null && (!Number.isInteger(parsedBranchId) || parsedBranchId <= 0)) {
    throw new AppError("branch_id must be a positive integer", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const availableOnly = parseBoolFlag(query.availableOnly ?? query.available_only);
  if (availableOnly) {
    if (parsedBranchId) {
      conditions.push(
        `EXISTS (SELECT 1 FROM book_copies bc WHERE bc.book_id = b.id AND bc.branch_id = ? AND bc.status = 'AVAILABLE')`
      );
      params.push(parsedBranchId);
    } else {
      conditions.push(
        `EXISTS (SELECT 1 FROM book_copies bc WHERE bc.book_id = b.id AND bc.status = 'AVAILABLE')`
      );
    }
  } else if (parsedBranchId) {
    conditions.push(
      `EXISTS (SELECT 1 FROM book_copies bc WHERE bc.book_id = b.id AND bc.branch_id = ? AND bc.status NOT IN ('LOST', 'WITHDRAWN'))`
    );
    params.push(parsedBranchId);
  }

  return {
    whereSql: conditions.join(" AND "),
    params,
    branchId: parsedBranchId,
  };
}

/**
 * Fetches aggregate copy counts and per-branch availability for a list of book IDs.
 */
async function attachBranchAvailability(books, branchIdFilter = null) {
  if (!books.length) return [];

  const bookIds = books.map((b) => b.id);
  const placeholders = bookIds.map(() => "?").join(", ");
  const queryParams = [...bookIds];
  let branchClause = "";

  if (branchIdFilter) {
    branchClause = "AND bc.branch_id = ?";
    queryParams.push(branchIdFilter);
  }

  const [copyRows] = await db.query(
    `
    SELECT
      bc.book_id,
      bc.branch_id,
      br.code AS branch_code,
      br.name AS branch_name,
      COUNT(CASE WHEN bc.status NOT IN ('LOST', 'WITHDRAWN') THEN 1 END) AS total_copies,
      COUNT(CASE WHEN bc.status = 'AVAILABLE' THEN 1 END) AS available_copies,
      COUNT(CASE WHEN bc.status = 'ISSUED' THEN 1 END) AS issued_copies,
      COUNT(CASE WHEN bc.status = 'RESERVED' THEN 1 END) AS reserved_copies
    FROM book_copies bc
    JOIN branches br ON br.id = bc.branch_id
    WHERE bc.book_id IN (${placeholders}) ${branchClause}
    GROUP BY bc.book_id, bc.branch_id, br.code, br.name
    ORDER BY bc.branch_id ASC
    `,
    queryParams
  );

  const byBook = new Map();
  for (const row of copyRows) {
    const entry = {
      branch_id: row.branch_id,
      branch_code: row.branch_code,
      branch_name: row.branch_name,
      total_copies: Number(row.total_copies || 0),
      available_copies: Number(row.available_copies || 0),
      issued_copies: Number(row.issued_copies || 0),
      reserved_copies: Number(row.reserved_copies || 0),
    };
    if (!byBook.has(row.book_id)) {
      byBook.set(row.book_id, []);
    }
    byBook.get(row.book_id).push(entry);
  }

  return books.map((book) => {
    const branches = byBook.get(book.id) || [];
    const totalCopies = branches.reduce((acc, b) => acc + b.total_copies, 0);
    const availableCopies = branches.reduce((acc, b) => acc + b.available_copies, 0);
    const issuedCopies = branches.reduce((acc, b) => acc + b.issued_copies, 0);
    const reservedCopies = branches.reduce((acc, b) => acc + b.reserved_copies, 0);

    return {
      ...book,
      total_copies: branches.length > 0 ? totalCopies : Number(book.quantity ?? 0),
      available_copies: branches.length > 0 ? availableCopies : Number(book.available ?? 0),
      issued_copies: issuedCopies,
      reserved_copies: reservedCopies,
      branch_availability: branches,
    };
  });
}

/**
 * Resolves a single active book by numeric id or ULID public_id.
 */
async function findBookByIdOrPublicId(identifier, executor = db, { lock = false } = {}) {
  const isNumeric = /^\d+$/.test(String(identifier));
  const field = isNumeric ? "b.id" : "b.public_id";
  const value = isNumeric ? Number(identifier) : String(identifier).trim();
  const lockSql = lock ? "FOR UPDATE" : "";

  const [rows] = await executor.query(
    `SELECT b.* FROM books b WHERE ${field} = ? AND b.deleted_at IS NULL ${lockSql}`,
    [value]
  );

  if (!rows.length) {
    throw new AppError("Book not found", 404, { code: "BOOK_NOT_FOUND" });
  }
  return rows[0];
}

/**
 * Recalculates and syncs books.quantity and books.available from book_copies.
 */
async function syncBookCopyCounts(conn, bookId) {
  const [[counts]] = await conn.query(
    `
    SELECT
      COUNT(CASE WHEN status NOT IN ('LOST', 'WITHDRAWN') THEN 1 END) AS total_active,
      COUNT(CASE WHEN status = 'AVAILABLE' THEN 1 END) AS available_count
    FROM book_copies
    WHERE book_id = ?
    `,
    [bookId]
  );

  const quantity = Number(counts?.total_active || 0);
  const available = Number(counts?.available_count || 0);

  await conn.query(
    "UPDATE books SET quantity = ?, available = ? WHERE id = ?",
    [quantity, available, bookId]
  );

  return { quantity, available };
}

/**
 * Generates a unique accession barcode for a physical copy.
 */
async function generateUniqueBarcode(conn, bookId, seedIndex = null) {
  const [[countRow]] = await conn.query(
    "SELECT COUNT(*) AS cnt FROM book_copies WHERE book_id = ?",
    [bookId]
  );
  let seq = seedIndex || Number(countRow?.cnt || 0) + 1;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate =
      attempt < 5
        ? `ACC-${bookId}-${String(seq + attempt).padStart(3, "0")}`
        : `ACC-${bookId}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const [existing] = await conn.query(
      "SELECT id FROM book_copies WHERE barcode = ?",
      [candidate]
    );
    if (!existing.length) {
      return candidate;
    }
  }

  return `ACC-${bookId}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

/**
 * Paginated OPAC & Catalog listing.
 */
async function listBooks(query = {}) {
  const { page, limit, offset, sortKey, orderBySql } = parsePagination(query);
  const { whereSql, params, branchId } = buildBookFilterSql(query);

  const [[countRow]] = await db.query(
    `SELECT COUNT(*) AS total FROM books b WHERE ${whereSql}`,
    params
  );
  const total = Number(countRow?.total || 0);

  const [rows] = await db.query(
    `SELECT b.* FROM books b WHERE ${whereSql} ORDER BY ${orderBySql} LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const items = await attachBranchAvailability(rows, branchId);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      sort: sortKey,
    },
  };
}

/**
 * Returns book metadata with physical copy summary and branch breakdown.
 */
async function getBookDetails(identifier) {
  const book = await findBookByIdOrPublicId(identifier);

  const [copies] = await db.query(
    `
    SELECT
      bc.id,
      bc.book_id,
      bc.branch_id,
      br.code AS branch_code,
      br.name AS branch_name,
      bc.barcode,
      bc.shelf_location,
      bc.condition_grade,
      bc.status,
      bc.created_at,
      bc.updated_at
    FROM book_copies bc
    JOIN branches br ON br.id = bc.branch_id
    WHERE bc.book_id = ?
    ORDER BY bc.id ASC
    `,
    [book.id]
  );

  const branchMap = new Map();
  let totalCopies = 0;
  let availableCopies = 0;
  let issuedCopies = 0;
  let reservedCopies = 0;
  let maintenanceCopies = 0;

  for (const copy of copies) {
    if (copy.status !== "LOST" && copy.status !== "WITHDRAWN") {
      totalCopies += 1;
    }
    if (copy.status === "AVAILABLE") availableCopies += 1;
    else if (copy.status === "ISSUED") issuedCopies += 1;
    else if (copy.status === "RESERVED") reservedCopies += 1;
    else if (copy.status === "MAINTENANCE") maintenanceCopies += 1;

    if (!branchMap.has(copy.branch_id)) {
      branchMap.set(copy.branch_id, {
        branch_id: copy.branch_id,
        branch_code: copy.branch_code,
        branch_name: copy.branch_name,
        total_copies: 0,
        available_copies: 0,
        shelf_locations: [],
      });
    }
    const branchEntry = branchMap.get(copy.branch_id);
    if (copy.status !== "LOST" && copy.status !== "WITHDRAWN") {
      branchEntry.total_copies += 1;
    }
    if (copy.status === "AVAILABLE") {
      branchEntry.available_copies += 1;
    }
    if (copy.shelf_location && !branchEntry.shelf_locations.includes(copy.shelf_location)) {
      branchEntry.shelf_locations.push(copy.shelf_location);
    }
  }

  return {
    ...book,
    copies_summary: {
      total_copies: copies.length > 0 ? totalCopies : Number(book.quantity ?? 0),
      available_copies: copies.length > 0 ? availableCopies : Number(book.available ?? 0),
      issued_copies: issuedCopies,
      reserved_copies: reservedCopies,
      maintenance_copies: maintenanceCopies,
      by_branch: Array.from(branchMap.values()),
    },
    copies,
  };
}

/**
 * Formats an institutional bibliographic citation for a book.
 */
async function getBookCitation(identifier, rawFormat = "bibtex") {
  const format = String(rawFormat || "bibtex").trim().toLowerCase();
  if (!CITATION_FORMATS.has(format)) {
    throw new AppError(
      `Unsupported citation format "${rawFormat}". Expected one of: bibtex, ris, apa, mla, chicago`,
      400,
      { code: "INVALID_CITATION_FORMAT" }
    );
  }

  const book = await findBookByIdOrPublicId(identifier);
  const year = book.published_year ? String(book.published_year) : "n.d.";
  const isbnVal = book.isbn_13 || book.isbn_10 || book.isbn || "";
  const citeKey = `librarium_${book.public_id || book.id}`;

  let citation = "";
  if (format === "bibtex") {
    const lines = [
      `@book{${citeKey},`,
      `  title = {${book.title}},`,
      `  author = {${book.author}},`,
      `  year = {${year}},`,
    ];
    if (isbnVal) lines.push(`  isbn = {${isbnVal}},`);
    lines.push(`  publisher = {Librarium}`);
    lines.push(`}`);
    citation = lines.join("\n");
  } else if (format === "ris") {
    const lines = [
      "TY  - BOOK",
      `TI  - ${book.title}`,
      `AU  - ${book.author}`,
    ];
    if (book.published_year) lines.push(`PY  - ${book.published_year}`);
    if (isbnVal) lines.push(`SN  - ${isbnVal}`);
    if (book.call_number) lines.push(`CN  - ${book.call_number}`);
    lines.push("ER  -");
    citation = lines.join("\n");
  } else if (format === "apa") {
    const isbnSuffix = isbnVal ? ` ISBN ${isbnVal}.` : "";
    citation = `${book.author} (${year}). ${book.title}.${isbnSuffix}`;
  } else if (format === "mla") {
    citation = `${book.author}. ${book.title}. ${book.published_year || "n.d."}.`;
  } else if (format === "chicago") {
    citation = `${book.author}. ${book.title}. ${book.published_year || "n.d."}.`;
  }

  return {
    id: book.id,
    public_id: book.public_id,
    title: book.title,
    author: book.author,
    format,
    citation,
  };
}

/**
 * Creates a bibliographic book record plus initial physical book_copies and audit log.
 */
async function createBook(payload = {}, actor = {}, uploadedImage = null) {
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const author = typeof payload.author === "string" ? payload.author.trim() : "";

  if (!title) {
    throw new AppError("Book title is required", 400, { code: "VALIDATION_ERROR" });
  }
  if (!author) {
    throw new AppError("Book author is required", 400, { code: "VALIDATION_ERROR" });
  }

  const quantity =
    payload.quantity !== undefined && payload.quantity !== null && String(payload.quantity).trim() !== ""
      ? parseNonNegativeInt(payload.quantity, "Quantity")
      : 1;

  const available =
    payload.available !== undefined && payload.available !== null && String(payload.available).trim() !== ""
      ? parseNonNegativeInt(payload.available, "Available copies")
      : quantity;

  if (available > quantity) {
    throw new AppError("Available copies cannot exceed total quantity", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const { isbn, isbn_10, isbn_13 } = parseAndValidateIsbn(payload.isbn);

  let publishedYear = null;
  if (
    payload.published_year !== undefined &&
    payload.published_year !== null &&
    String(payload.published_year).trim() !== ""
  ) {
    publishedYear = parseNonNegativeInt(payload.published_year, "Published year");
  }

  const format = payload.format
    ? String(payload.format).trim().toUpperCase()
    : "PAPERBACK";
  if (!ALLOWED_FORMATS.has(format)) {
    throw new AppError("Invalid book format", 400, { code: "VALIDATION_ERROR" });
  }

  const replacementCostPaise =
    payload.replacement_cost_paise !== undefined &&
    payload.replacement_cost_paise !== null &&
    String(payload.replacement_cost_paise).trim() !== ""
      ? parseNonNegativeInt(payload.replacement_cost_paise, "replacement_cost_paise")
      : 0;

  const isReferenceOnly = Boolean(
    payload.is_reference_only === true ||
      payload.is_reference_only === "true" ||
      payload.is_reference_only === 1 ||
      payload.is_reference_only === "1"
  );

  const branchId = payload.branch_id ? Number(payload.branch_id) : 1;
  if (!Number.isInteger(branchId) || branchId <= 0) {
    throw new AppError("branch_id must be a positive integer", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const category =
    payload.category !== undefined && payload.category !== null && String(payload.category).trim() !== ""
      ? String(payload.category).trim()
      : null;
  const callNumber =
    payload.call_number !== undefined && payload.call_number !== null && String(payload.call_number).trim() !== ""
      ? String(payload.call_number).trim()
      : null;
  const description =
    payload.description !== undefined && payload.description !== null && String(payload.description).trim() !== ""
      ? String(payload.description).trim()
      : null;
  const shelfLocation =
    payload.shelf_location !== undefined && payload.shelf_location !== null && String(payload.shelf_location).trim() !== ""
      ? String(payload.shelf_location).trim()
      : null;
  const image = uploadedImage || (typeof payload.image === "string" && payload.image.trim() ? payload.image.trim() : null);

  const publicId = generateUlid();

  return db.withTransaction(async (conn) => {
    const [branchRows] = await conn.query("SELECT id FROM branches WHERE id = ?", [branchId]);
    if (!branchRows.length) {
      throw new AppError("Target branch not found", 404, { code: "BRANCH_NOT_FOUND" });
    }

    const [insertRes] = await conn.query(
      `
      INSERT INTO books (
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
        image,
        call_number,
        format,
        description,
        replacement_cost_paise,
        is_reference_only
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        publishedYear,
        image,
        callNumber,
        format,
        description,
        replacementCostPaise,
        isReferenceOnly ? 1 : 0,
      ]
    );

    const bookId = insertRes.insertId;
    const providedBarcodes = Array.isArray(payload.barcodes) ? payload.barcodes : [];
    const createdCopies = [];

    for (let i = 1; i <= quantity; i += 1) {
      const status = i <= available ? "AVAILABLE" : "ISSUED";
      const customBarcode =
        typeof providedBarcodes[i - 1] === "string" && providedBarcodes[i - 1].trim()
          ? providedBarcodes[i - 1].trim()
          : null;
      const barcode = customBarcode || (await generateUniqueBarcode(conn, bookId, i));

      const [copyRes] = await conn.query(
        `
        INSERT INTO book_copies (
          book_id,
          branch_id,
          barcode,
          shelf_location,
          condition_grade,
          status
        ) VALUES (?, ?, ?, ?, 'GOOD', ?)
        `,
        [bookId, branchId, barcode, shelfLocation, status]
      );

      createdCopies.push({
        id: copyRes.insertId,
        book_id: bookId,
        branch_id: branchId,
        barcode,
        shelf_location: shelfLocation,
        condition_grade: "GOOD",
        status,
      });
    }

    const [[createdBook]] = await conn.query("SELECT * FROM books WHERE id = ?", [bookId]);

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "BOOK_CREATED",
        entityType: "books",
        entityId: String(bookId),
        after: { ...createdBook, copies_created: createdCopies.length },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      ...createdBook,
      copies: createdCopies,
    };
  });
}

/**
 * Partially updates a bibliographic book record.
 */
async function updateBook(identifier, payload = {}, actor = {}, uploadedImage = null) {
  return db.withTransaction(async (conn) => {
    const existing = await findBookByIdOrPublicId(identifier, conn, { lock: true });

    const updates = {};
    if (payload.title !== undefined) {
      const title = String(payload.title || "").trim();
      if (!title) {
        throw new AppError("Book title cannot be empty", 400, { code: "VALIDATION_ERROR" });
      }
      updates.title = title;
    }

    if (payload.author !== undefined) {
      const author = String(payload.author || "").trim();
      if (!author) {
        throw new AppError("Book author cannot be empty", 400, { code: "VALIDATION_ERROR" });
      }
      updates.author = author;
    }

    if (payload.category !== undefined) {
      updates.category =
        payload.category !== null && String(payload.category).trim() !== ""
          ? String(payload.category).trim()
          : null;
    }

    if (payload.isbn !== undefined) {
      const parsedIsbn = parseAndValidateIsbn(payload.isbn);
      updates.isbn = parsedIsbn.isbn;
      updates.isbn_10 = parsedIsbn.isbn_10;
      updates.isbn_13 = parsedIsbn.isbn_13;
    }

    if (payload.published_year !== undefined) {
      updates.published_year =
        payload.published_year === null || String(payload.published_year).trim() === ""
          ? null
          : parseNonNegativeInt(payload.published_year, "Published year");
    }

    if (payload.call_number !== undefined) {
      updates.call_number =
        payload.call_number !== null && String(payload.call_number).trim() !== ""
          ? String(payload.call_number).trim()
          : null;
    }

    if (payload.format !== undefined) {
      const format = String(payload.format || "").trim().toUpperCase();
      if (!ALLOWED_FORMATS.has(format)) {
        throw new AppError("Invalid book format", 400, { code: "VALIDATION_ERROR" });
      }
      updates.format = format;
    }

    if (payload.description !== undefined) {
      updates.description =
        payload.description !== null && String(payload.description).trim() !== ""
          ? String(payload.description).trim()
          : null;
    }

    if (payload.replacement_cost_paise !== undefined) {
      updates.replacement_cost_paise = parseNonNegativeInt(
        payload.replacement_cost_paise,
        "replacement_cost_paise"
      );
    }

    if (payload.is_reference_only !== undefined) {
      updates.is_reference_only =
        payload.is_reference_only === true ||
        payload.is_reference_only === "true" ||
        payload.is_reference_only === 1 ||
        payload.is_reference_only === "1"
          ? 1
          : 0;
    }

    if (uploadedImage) {
      updates.image = uploadedImage;
    } else if (payload.image !== undefined) {
      updates.image =
        payload.image !== null && String(payload.image).trim() !== ""
          ? String(payload.image).trim()
          : null;
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) {
      throw new AppError("No valid fields provided for update", 400, {
        code: "VALIDATION_ERROR",
      });
    }

    const setClause = keys.map((k) => `${k} = ?`).join(", ");
    const values = keys.map((k) => updates[k]);

    await conn.query(`UPDATE books SET ${setClause} WHERE id = ?`, [
      ...values,
      existing.id,
    ]);

    const [[updatedBook]] = await conn.query("SELECT * FROM books WHERE id = ?", [
      existing.id,
    ]);

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "BOOK_UPDATED",
        entityType: "books",
        entityId: String(existing.id),
        before: existing,
        after: updatedBook,
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return updatedBook;
  });
}

/**
 * Soft-deletes a book if it has no active issued/reserved copies or active borrowings.
 */
async function deleteBook(identifier, actor = {}) {
  return db.withTransaction(async (conn) => {
    const existing = await findBookByIdOrPublicId(identifier, conn, { lock: true });

    const [[activeCopyCheck]] = await conn.query(
      `
      SELECT COUNT(*) AS active_copies
      FROM book_copies
      WHERE book_id = ? AND status IN ('ISSUED', 'RESERVED', 'IN_TRANSIT')
      `,
      [existing.id]
    );

    if (Number(activeCopyCheck?.active_copies || 0) > 0) {
      throw new AppError(
        "Cannot delete book while copies are issued, reserved, or in transit",
        409,
        { code: "BOOK_HAS_ACTIVE_COPIES" }
      );
    }

    const [[activeBorrowCheck]] = await conn.query(
      `
      SELECT COUNT(*) AS active_loans
      FROM borrowings
      WHERE book_id = ? AND status IN ('Issued', 'ISSUED', 'OVERDUE')
      `,
      [existing.id]
    );

    if (Number(activeBorrowCheck?.active_loans || 0) > 0) {
      throw new AppError(
        "Cannot delete book with active borrowings",
        409,
        { code: "BOOK_HAS_ACTIVE_BORROWINGS" }
      );
    }

    await conn.query(
      "UPDATE books SET deleted_at = NOW(), available = 0 WHERE id = ?",
      [existing.id]
    );

    await conn.query(
      "UPDATE book_copies SET status = 'WITHDRAWN' WHERE book_id = ? AND status IN ('AVAILABLE', 'MAINTENANCE')",
      [existing.id]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "BOOK_DELETED",
        entityType: "books",
        entityId: String(existing.id),
        before: existing,
        after: { deleted: true },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return { id: existing.id, public_id: existing.public_id, deleted: true };
  });
}

/**
 * Lists all physical copies for a book.
 */
async function listBookCopies(identifier) {
  const book = await findBookByIdOrPublicId(identifier);
  const [copies] = await db.query(
    `
    SELECT
      bc.*,
      br.code AS branch_code,
      br.name AS branch_name
    FROM book_copies bc
    JOIN branches br ON br.id = bc.branch_id
    WHERE bc.book_id = ?
    ORDER BY bc.id ASC
    `,
    [book.id]
  );

  return { book, copies };
}

/**
 * Adds a new physical copy to a book and syncs books.quantity / books.available.
 */
async function addBookCopy(identifier, payload = {}, actor = {}) {
  return db.withTransaction(async (conn) => {
    const book = await findBookByIdOrPublicId(identifier, conn, { lock: true });

    const branchId = payload.branch_id ? Number(payload.branch_id) : 1;
    if (!Number.isInteger(branchId) || branchId <= 0) {
      throw new AppError("branch_id must be a positive integer", 400, {
        code: "VALIDATION_ERROR",
      });
    }

    const [branchRows] = await conn.query("SELECT id FROM branches WHERE id = ?", [branchId]);
    if (!branchRows.length) {
      throw new AppError("Branch not found", 404, { code: "BRANCH_NOT_FOUND" });
    }

    const conditionGrade = payload.condition_grade
      ? String(payload.condition_grade).trim().toUpperCase()
      : "GOOD";
    if (!ALLOWED_CONDITIONS.has(conditionGrade)) {
      throw new AppError("Invalid condition_grade", 400, { code: "VALIDATION_ERROR" });
    }

    const status = payload.status
      ? String(payload.status).trim().toUpperCase()
      : "AVAILABLE";
    if (!ALLOWED_COPY_STATUSES.has(status)) {
      throw new AppError("Invalid copy status", 400, { code: "VALIDATION_ERROR" });
    }

    const shelfLocation =
      payload.shelf_location !== undefined &&
      payload.shelf_location !== null &&
      String(payload.shelf_location).trim() !== ""
        ? String(payload.shelf_location).trim()
        : null;

    const barcode =
      typeof payload.barcode === "string" && payload.barcode.trim()
        ? payload.barcode.trim()
        : await generateUniqueBarcode(conn, book.id);

    const [insertRes] = await conn.query(
      `
      INSERT INTO book_copies (
        book_id,
        branch_id,
        barcode,
        shelf_location,
        condition_grade,
        status
      ) VALUES (?, ?, ?, ?, ?, ?)
      `,
      [book.id, branchId, barcode, shelfLocation, conditionGrade, status]
    );

    const counts = await syncBookCopyCounts(conn, book.id);

    const [[createdCopy]] = await conn.query(
      `
      SELECT bc.*, br.code AS branch_code, br.name AS branch_name
      FROM book_copies bc
      JOIN branches br ON br.id = bc.branch_id
      WHERE bc.id = ?
      `,
      [insertRes.insertId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "COPY_CREATED",
        entityType: "book_copies",
        entityId: String(createdCopy.id),
        after: { ...createdCopy, book_counts: counts },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      copy: createdCopy,
      book_counts: counts,
    };
  });
}

/**
 * Updates a physical copy's shelf_location, condition_grade, status, or branch_id
 * and syncs parent book counts.
 */
async function updateBookCopy(copyId, payload = {}, actor = {}) {
  const numericCopyId = Number(copyId);
  if (!Number.isInteger(numericCopyId) || numericCopyId <= 0) {
    throw new AppError("Invalid copyId", 400, { code: "VALIDATION_ERROR" });
  }

  return db.withTransaction(async (conn) => {
    const [[existing]] = await conn.query(
      "SELECT * FROM book_copies WHERE id = ? FOR UPDATE",
      [numericCopyId]
    );

    if (!existing) {
      throw new AppError("Book copy not found", 404, { code: "COPY_NOT_FOUND" });
    }

    const updates = {};
    if (payload.shelf_location !== undefined) {
      updates.shelf_location =
        payload.shelf_location !== null && String(payload.shelf_location).trim() !== ""
          ? String(payload.shelf_location).trim()
          : null;
    }

    if (payload.condition_grade !== undefined) {
      const conditionGrade = String(payload.condition_grade || "").trim().toUpperCase();
      if (!ALLOWED_CONDITIONS.has(conditionGrade)) {
        throw new AppError("Invalid condition_grade", 400, { code: "VALIDATION_ERROR" });
      }
      updates.condition_grade = conditionGrade;
    }

    if (payload.status !== undefined) {
      const status = String(payload.status || "").trim().toUpperCase();
      if (!ALLOWED_COPY_STATUSES.has(status)) {
        throw new AppError("Invalid copy status", 400, { code: "VALIDATION_ERROR" });
      }
      updates.status = status;
    }

    if (payload.branch_id !== undefined) {
      const branchId = Number(payload.branch_id);
      if (!Number.isInteger(branchId) || branchId <= 0) {
        throw new AppError("branch_id must be a positive integer", 400, {
          code: "VALIDATION_ERROR",
        });
      }
      const [branchRows] = await conn.query("SELECT id FROM branches WHERE id = ?", [branchId]);
      if (!branchRows.length) {
        throw new AppError("Branch not found", 404, { code: "BRANCH_NOT_FOUND" });
      }
      updates.branch_id = branchId;
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) {
      throw new AppError("No valid copy fields provided for update", 400, {
        code: "VALIDATION_ERROR",
      });
    }

    const setClause = keys.map((k) => `${k} = ?`).join(", ");
    await conn.query(`UPDATE book_copies SET ${setClause} WHERE id = ?`, [
      ...keys.map((k) => updates[k]),
      numericCopyId,
    ]);

    const counts = await syncBookCopyCounts(conn, existing.book_id);

    const [[updatedCopy]] = await conn.query(
      `
      SELECT bc.*, br.code AS branch_code, br.name AS branch_name
      FROM book_copies bc
      JOIN branches br ON br.id = bc.branch_id
      WHERE bc.id = ?
      `,
      [numericCopyId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "COPY_UPDATED",
        entityType: "book_copies",
        entityId: String(numericCopyId),
        before: existing,
        after: updatedCopy,
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      copy: updatedCopy,
      book_counts: counts,
    };
  });
}

/**
 * Instant scanner lookup by copy barcode.
 */
async function lookupCopyByBarcode(barcode) {
  const code = typeof barcode === "string" ? barcode.trim() : "";
  if (!code) {
    throw new AppError("Barcode is required", 400, { code: "VALIDATION_ERROR" });
  }

  const [rows] = await db.query(
    `
    SELECT
      bc.id,
      bc.book_id,
      bc.branch_id,
      bc.barcode,
      bc.shelf_location,
      bc.condition_grade,
      bc.status,
      bc.created_at,
      bc.updated_at,
      br.code AS branch_code,
      br.name AS branch_name,
      b.public_id AS book_public_id,
      b.title,
      b.author,
      b.category,
      b.isbn,
      b.isbn_10,
      b.isbn_13,
      b.call_number,
      b.format,
      b.published_year,
      b.image,
      b.is_reference_only,
      b.replacement_cost_paise,
      b.quantity,
      b.available
    FROM book_copies bc
    JOIN books b ON b.id = bc.book_id
    JOIN branches br ON br.id = bc.branch_id
    WHERE bc.barcode = ? AND b.deleted_at IS NULL
    LIMIT 1
    `,
    [code]
  );

  if (!rows.length) {
    throw new AppError(`No copy found for barcode "${code}"`, 404, {
      code: "COPY_NOT_FOUND",
    });
  }

  const row = rows[0];
  return {
    id: row.id,
    book_id: row.book_id,
    branch_id: row.branch_id,
    branch_code: row.branch_code,
    branch_name: row.branch_name,
    barcode: row.barcode,
    shelf_location: row.shelf_location,
    condition_grade: row.condition_grade,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    book: {
      id: row.book_id,
      public_id: row.book_public_id,
      title: row.title,
      author: row.author,
      category: row.category,
      isbn: row.isbn,
      isbn_10: row.isbn_10,
      isbn_13: row.isbn_13,
      call_number: row.call_number,
      format: row.format,
      published_year: row.published_year,
      image: row.image,
      is_reference_only: Boolean(row.is_reference_only),
      replacement_cost_paise: Number(row.replacement_cost_paise || 0),
      quantity: Number(row.quantity || 0),
      available: Number(row.available || 0),
    },
  };
}

/**
 * Parses CSV text into an array of row objects using the first row as normalized snake_case headers.
 * Handles quoted fields, escaped quotes (""), and CRLF/LF line endings.
 */
function parseCsvText(csvText) {
  if (typeof csvText !== "string" || !csvText.trim()) {
    return [];
  }

  const rows = [];
  let currentRow = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && next === "\n") {
        i += 1;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell !== "")) {
    rows.push(currentRow);
  }

  if (rows.length < 2) {
    return [];
  }

  const headers = rows[0].map((h) =>
    h
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
  );

  return rows.slice(1).map((values) => {
    const obj = {};
    headers.forEach((header, idx) => {
      if (header) {
        obj[header] = values[idx] !== undefined ? values[idx] : "";
      }
    });
    return obj;
  });
}

/**
 * Validates ISBN and fetches bibliographic metadata from OpenLibrary API.
 */
async function lookupIsbnMetadata(rawIsbn) {
  const parsed = parseAndValidateIsbn(rawIsbn);
  const lookupIsbn = parsed.isbn_13 || parsed.isbn_10 || parsed.isbn;
  if (!lookupIsbn) {
    throw new AppError("ISBN is required", 400, { code: "VALIDATION_ERROR" });
  }

  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(
    lookupIsbn
  )}&format=json&jscmd=data`;

  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    throw new AppError("Unable to reach OpenLibrary metadata service", 502, {
      code: "UPSTREAM_LOOKUP_FAILED",
      details: [{ reason: err?.message || "Network timeout" }],
    });
  }

  if (!response.ok) {
    throw new AppError(
      `OpenLibrary lookup failed with status ${response.status}`,
      502,
      { code: "UPSTREAM_LOOKUP_FAILED" }
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new AppError("Invalid JSON received from OpenLibrary", 502, {
      code: "UPSTREAM_LOOKUP_FAILED",
    });
  }

  const entry = data?.[`ISBN:${lookupIsbn}`] || data?.[`ISBN:${parsed.isbn_10}`] || data?.[`ISBN:${parsed.isbn_13}`];
  if (!entry || !entry.title) {
    throw new AppError(`No book metadata found for ISBN ${lookupIsbn}`, 404, {
      code: "ISBN_METADATA_NOT_FOUND",
    });
  }

  const authors = Array.isArray(entry.authors)
    ? entry.authors.map((a) => a?.name).filter(Boolean)
    : [];
  const yearMatch =
    typeof entry.publish_date === "string"
      ? entry.publish_date.match(/(\d{4})/)
      : null;

  return {
    isbn: lookupIsbn,
    isbn_10: parsed.isbn_10,
    isbn_13: parsed.isbn_13,
    title: entry.title,
    subtitle: entry.subtitle || null,
    authors,
    author: authors.join(", ") || null,
    published_year: yearMatch ? Number(yearMatch[1]) : null,
    page_count: Number.isFinite(Number(entry.number_of_pages))
      ? Number(entry.number_of_pages)
      : null,
    publisher:
      Array.isArray(entry.publishers) && entry.publishers[0]?.name
        ? entry.publishers[0].name
        : null,
    category:
      Array.isArray(entry.subjects) && entry.subjects[0]?.name
        ? entry.subjects[0].name
        : null,
    cover_url:
      entry.cover?.large || entry.cover?.medium || entry.cover?.small || null,
  };
}

/**
 * Bulk validates and optionally imports books (+ initial book_copies) from JSON rows or CSV.
 */
async function bulkImportBooks(payload = {}, actor = {}) {
  const dryRun = parseBoolFlag(payload.dryRun);
  const skipErrors = parseBoolFlag(payload.skipErrors);

  const rawRows = Array.isArray(payload.rows)
    ? payload.rows
    : parseCsvText(payload.csv);

  if (!rawRows.length) {
    throw new AppError("No rows provided for bulk book import", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const [existingIsbnRows] = await db.query(
    "SELECT isbn, isbn_10, isbn_13 FROM books WHERE deleted_at IS NULL"
  );
  const existingIsbns = new Set();
  for (const r of existingIsbnRows) {
    if (r.isbn) existingIsbns.add(String(r.isbn).replace(/[-\s]/g, "").toUpperCase());
    if (r.isbn_10) existingIsbns.add(String(r.isbn_10).toUpperCase());
    if (r.isbn_13) existingIsbns.add(String(r.isbn_13).toUpperCase());
  }

  const batchIsbns = new Set();
  const validRows = [];
  const errors = [];

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 1;
    const rowErrors = [];

    const title = typeof rawRow?.title === "string" ? rawRow.title.trim() : "";
    const author = typeof rawRow?.author === "string" ? rawRow.author.trim() : "";
    if (!title) rowErrors.push("title is required");
    if (!author) rowErrors.push("author is required");

    let quantity = 1;
    if (
      rawRow?.quantity !== undefined &&
      rawRow?.quantity !== null &&
      String(rawRow.quantity).trim() !== ""
    ) {
      const q = Number(rawRow.quantity);
      if (!Number.isInteger(q) || q < 0) {
        rowErrors.push("quantity must be an integer >= 0");
      } else {
        quantity = q;
      }
    }

    let available = quantity;
    if (
      rawRow?.available !== undefined &&
      rawRow?.available !== null &&
      String(rawRow.available).trim() !== ""
    ) {
      const a = Number(rawRow.available);
      if (!Number.isInteger(a) || a < 0 || a > quantity) {
        rowErrors.push("available must be an integer between 0 and quantity");
      } else {
        available = a;
      }
    }

    let publishedYear = null;
    if (
      rawRow?.published_year !== undefined &&
      rawRow?.published_year !== null &&
      String(rawRow.published_year).trim() !== ""
    ) {
      const y = Number(rawRow.published_year);
      if (!Number.isInteger(y) || y < 0) {
        rowErrors.push("published_year must be a non-negative integer");
      } else {
        publishedYear = y;
      }
    }

    const format = rawRow?.format
      ? String(rawRow.format).trim().toUpperCase()
      : "PAPERBACK";
    if (!ALLOWED_FORMATS.has(format)) {
      rowErrors.push(`Invalid format "${format}"`);
    }

    let parsedIsbn = { isbn: null, isbn_10: null, isbn_13: null };
    if (
      rawRow?.isbn !== undefined &&
      rawRow?.isbn !== null &&
      String(rawRow.isbn).trim() !== ""
    ) {
      try {
        parsedIsbn = parseAndValidateIsbn(rawRow.isbn);
        const key = (parsedIsbn.isbn_13 || parsedIsbn.isbn_10 || parsedIsbn.isbn || "").toUpperCase();
        if (key && existingIsbns.has(key)) {
          rowErrors.push(`Duplicate ISBN "${key}" already exists in catalog`);
        } else if (key && batchIsbns.has(key)) {
          rowErrors.push(`Duplicate ISBN "${key}" within import batch`);
        } else if (key) {
          batchIsbns.add(key);
        }
      } catch (err) {
        rowErrors.push(err.message || "Invalid ISBN");
      }
    }

    const branchId = rawRow?.branch_id ? Number(rawRow.branch_id) : 1;
    if (!Number.isInteger(branchId) || branchId <= 0) {
      rowErrors.push("branch_id must be a positive integer");
    }

    if (rowErrors.length > 0) {
      errors.push({
        row: rowNumber,
        title: title || null,
        errors: rowErrors,
      });
    } else {
      validRows.push({
        row: rowNumber,
        title,
        author,
        category:
          rawRow?.category && String(rawRow.category).trim() !== ""
            ? String(rawRow.category).trim()
            : null,
        ...parsedIsbn,
        quantity,
        available,
        published_year: publishedYear,
        call_number:
          rawRow?.call_number && String(rawRow.call_number).trim() !== ""
            ? String(rawRow.call_number).trim()
            : null,
        format,
        description:
          rawRow?.description && String(rawRow.description).trim() !== ""
            ? String(rawRow.description).trim()
            : null,
        shelf_location:
          rawRow?.shelf_location && String(rawRow.shelf_location).trim() !== ""
            ? String(rawRow.shelf_location).trim()
            : null,
        branch_id: branchId,
      });
    }
  });

  if (dryRun) {
    return {
      dryRun: true,
      totalRows: rawRows.length,
      validCount: validRows.length,
      errorCount: errors.length,
      validRows,
      errors,
    };
  }

  if (errors.length > 0 && !skipErrors) {
    throw new AppError("Bulk book import validation failed", 400, {
      code: "IMPORT_VALIDATION_FAILED",
      details: errors,
    });
  }

  if (validRows.length === 0) {
    throw new AppError("No valid book rows to import", 400, {
      code: "IMPORT_VALIDATION_FAILED",
      details: errors,
    });
  }

  return db.withTransaction(async (conn) => {
    const imported = [];

    for (const item of validRows) {
      const publicId = generateUlid();
      const [insertRes] = await conn.query(
        `
        INSERT INTO books (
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
          call_number,
          format,
          description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          publicId,
          item.title,
          item.author,
          item.category,
          item.isbn,
          item.isbn_10,
          item.isbn_13,
          item.quantity,
          item.available,
          item.published_year,
          item.call_number,
          item.format,
          item.description,
        ]
      );

      const bookId = insertRes.insertId;
      for (let i = 1; i <= item.quantity; i += 1) {
        const status = i <= item.available ? "AVAILABLE" : "ISSUED";
        const barcode = await generateUniqueBarcode(conn, bookId, i);
        await conn.query(
          `
          INSERT INTO book_copies (
            book_id,
            branch_id,
            barcode,
            shelf_location,
            condition_grade,
            status
          ) VALUES (?, ?, ?, ?, 'GOOD', ?)
          `,
          [bookId, item.branch_id, barcode, item.shelf_location, status]
        );
      }

      imported.push({ id: bookId, public_id: publicId, title: item.title });
    }

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "BOOKS_BULK_IMPORTED",
        entityType: "books",
        entityId: "bulk",
        after: { importedCount: imported.length, errorCount: errors.length },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      dryRun: false,
      totalRows: rawRows.length,
      importedCount: imported.length,
      errorCount: errors.length,
      imported,
      errors,
    };
  });
}

/**
 * Generates a multi-label A4 PDF sheet of copy barcode / spine labels.
 */
async function generateCopyLabelsPdf(payload = {}) {
  const copyIds = Array.isArray(payload.copy_ids)
    ? payload.copy_ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    : [];
  const bookId = payload.book_id ? Number(payload.book_id) : null;

  if (!copyIds.length && (!bookId || !Number.isInteger(bookId) || bookId <= 0)) {
    throw new AppError("Provide copy_ids array or a valid book_id", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const conditions = ["b.deleted_at IS NULL"];
  const params = [];

  if (copyIds.length) {
    conditions.push(`bc.id IN (${copyIds.map(() => "?").join(", ")})`);
    params.push(...copyIds);
  }
  if (bookId) {
    conditions.push("bc.book_id = ?");
    params.push(bookId);
  }

  const [copies] = await db.query(
    `
    SELECT
      bc.id,
      bc.barcode,
      bc.shelf_location,
      bc.status,
      bc.condition_grade,
      br.code AS branch_code,
      b.title,
      b.author,
      b.call_number,
      b.public_id
    FROM book_copies bc
    JOIN books b ON b.id = bc.book_id
    JOIN branches br ON br.id = bc.branch_id
    WHERE ${conditions.join(" AND ")}
    ORDER BY bc.book_id ASC, bc.id ASC
    `,
    params
  );

  if (!copies.length) {
    throw new AppError("No physical copies found for label generation", 404, {
      code: "COPIES_NOT_FOUND",
    });
  }

  const buffer = await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 24,
      info: { Title: "Librarium Copy Barcode Labels" },
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const cols = 3;
    const rowsPerPage = 8;
    const perPage = cols * rowsPerPage;
    const startX = 24;
    const startY = 24;
    const cellW = 176;
    const cellH = 96;
    const gapX = 8;
    const gapY = 4;

    copies.forEach((copy, idx) => {
      if (idx > 0 && idx % perPage === 0) {
        doc.addPage();
      }
      const pageIdx = idx % perPage;
      const col = pageIdx % cols;
      const row = Math.floor(pageIdx / cols);
      const x = startX + col * (cellW + gapX);
      const y = startY + row * (cellH + gapY);

      doc
        .lineWidth(0.6)
        .strokeColor("#CBD5E1")
        .rect(x, y, cellW, cellH)
        .stroke();

      // Label header bar
      doc.rect(x, y, cellW, 14).fill("#0F172A");
      doc
        .fillColor("#F8FAFC")
        .font("Helvetica-Bold")
        .fontSize(6.5)
        .text(`LIBRARIUM · ${copy.branch_code || "MAIN"}`, x + 6, y + 4, {
          width: cellW - 12,
        });

      const callOrShelf = copy.call_number || copy.shelf_location || "";
      if (callOrShelf) {
        doc
          .fillColor("#93C5FD")
          .font("Courier-Bold")
          .fontSize(6.5)
          .text(String(callOrShelf).slice(0, 16), x + 6, y + 4, {
            width: cellW - 12,
            align: "right",
          });
      }

      // Title & author
      doc
        .fillColor("#0F172A")
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .text(String(copy.title || "").slice(0, 42), x + 6, y + 18, {
          width: cellW - 12,
          height: 18,
          ellipsis: true,
        });

      doc
        .fillColor("#475569")
        .font("Helvetica")
        .fontSize(6.5)
        .text(String(copy.author || "").slice(0, 32), x + 6, y + 36, {
          width: cellW - 12,
        });

      // Deterministic barcode bars
      const code = String(copy.barcode || `COPY-${copy.id}`);
      let barX = x + 8;
      const barY = y + 48;
      doc.fillColor("#0F172A");
      for (let i = 0; i < code.length; i += 1) {
        const ch = code.charCodeAt(i);
        const w1 = (ch % 2) + 1;
        const w2 = ((ch >> 3) % 2) + 1;
        if (barX + w1 + w2 + 3 > x + cellW - 8) break;
        doc.rect(barX, barY, w1, 24).fill();
        barX += w1 + 1.5;
        doc.rect(barX, barY, w2, 24).fill();
        barX += w2 + 1.8;
      }

      doc
        .fillColor("#0F172A")
        .font("Courier-Bold")
        .fontSize(7.5)
        .text(code, x + 6, y + 76, { width: cellW - 12, align: "center" });

      doc
        .fillColor("#64748B")
        .font("Helvetica")
        .fontSize(5.5)
        .text(
          `${copy.condition_grade || "GOOD"} · ${copy.status || "AVAILABLE"}`,
          x + 6,
          y + 86,
          { width: cellW - 12, align: "center" }
        );
    });

    doc.end();
  });

  return {
    buffer,
    filename: "copy-labels.pdf",
    count: copies.length,
  };
}

module.exports = {
  generateUlid,
  parseCsvText,
  parseAndValidateIsbn,
  syncBookCopyCounts,
  generateUniqueBarcode,
  listBooks,
  getBookDetails,
  getBookCitation,
  lookupIsbnMetadata,
  bulkImportBooks,
  createBook,
  updateBook,
  deleteBook,
  listBookCopies,
  addBookCopy,
  updateBookCopy,
  lookupCopyByBarcode,
  generateCopyLabelsPdf,
};
