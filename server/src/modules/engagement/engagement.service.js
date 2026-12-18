const db = require("../../config/db");
const { recordAudit } = require("../../services/auditService");
const { AppError } = require("../../middleware/errorHandler");

const ACQUISITION_SORT_MAP = {
  "upvotes:desc": "ar.upvotes DESC, ar.created_at DESC, ar.id DESC",
  "upvotes:asc": "ar.upvotes ASC, ar.created_at DESC, ar.id DESC",
  "created_at:desc": "ar.created_at DESC, ar.id DESC",
  "created_at:asc": "ar.created_at ASC, ar.id ASC",
  "title:asc": "ar.title ASC, ar.id DESC",
};

/**
 * Normalizes optional text input by trimming and converting empty strings to null.
 * @param {string|null|undefined} value
 * @returns {string|null}
 */
function normalizeOptionalText(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Builds normalized pagination parameters and SQL limit/offset values.
 * @param {{ page?: number|string, limit?: number|string }} query
 * @returns {{ page: number, limit: number, offset: number }}
 */
function normalizePagination(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

/**
 * Resolves a numeric book id or ULID public_id to the internal numeric book id.
 * @param {string|number} bookIdentifier
 * @param {import("mysql2/promise").Pool|import("mysql2/promise").PoolConnection} [conn]
 * @returns {Promise<number>}
 */
async function resolveBookId(bookIdentifier, conn = db) {
  const raw = String(bookIdentifier ?? "").trim();
  if (!raw) {
    throw new AppError("Book not found", 404, { code: "BOOK_NOT_FOUND" });
  }

  const isNumeric = /^\d+$/.test(raw);
  const sql = isNumeric
    ? "SELECT id FROM books WHERE id = ? AND deleted_at IS NULL LIMIT 1"
    : "SELECT id FROM books WHERE public_id = ? AND deleted_at IS NULL LIMIT 1";
  const param = isNumeric ? Number(raw) : raw;

  const [rows] = await conn.query(sql, [param]);
  if (!rows.length) {
    throw new AppError("Book not found", 404, { code: "BOOK_NOT_FOUND" });
  }

  return Number(rows[0].id);
}

/**
 * Maps an acquisition request DB row into its API representation.
 * @param {Record<string, any>} row
 * @returns {Record<string, any>}
 */
function formatAcquisitionRequest(row) {
  return {
    id: Number(row.id),
    title: row.title,
    author: row.author ?? null,
    isbn: row.isbn ?? null,
    category: row.category ?? null,
    requested_by_user_id: Number(row.requested_by_user_id),
    requester_name: row.requester_name ?? null,
    reason: row.reason ?? null,
    upvotes: Number(row.upvotes ?? 0),
    status: row.status,
    review_notes: row.review_notes ?? null,
    user_voted: Boolean(row.user_voted),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Lists acquisition requests with requester name, upvote count, and user_voted flag.
 * @param {number} userId
 * @param {{ page?: number, limit?: number, status?: string, q?: string, sort?: string }} filters
 */
async function listAcquisitionRequests(userId, filters = {}) {
  const { page, limit, offset } = normalizePagination(filters);
  const sortKey = ACQUISITION_SORT_MAP[filters.sort] ? filters.sort : "upvotes:desc";
  const orderBySql = ACQUISITION_SORT_MAP[sortKey];

  const whereClauses = [];
  const params = [];

  if (filters.status) {
    whereClauses.push("ar.status = ?");
    params.push(filters.status);
  }

  const search = normalizeOptionalText(filters.q);
  if (search) {
    const like = `%${search}%`;
    whereClauses.push(
      "(ar.title LIKE ? OR ar.author LIKE ? OR ar.isbn LIKE ? OR ar.category LIKE ?)"
    );
    params.push(like, like, like, like);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const [[countRow]] = await db.query(
    `SELECT COUNT(*) AS total FROM acquisition_requests ar ${whereSql}`,
    params
  );
  const total = Number(countRow?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const [rows] = await db.query(
    `SELECT
       ar.id,
       ar.title,
       ar.author,
       ar.isbn,
       ar.category,
       ar.requested_by_user_id,
       u.full_name AS requester_name,
       ar.reason,
       ar.upvotes,
       ar.status,
       ar.review_notes,
       ar.created_at,
       ar.updated_at,
       CASE WHEN av.user_id IS NOT NULL THEN 1 ELSE 0 END AS user_voted
     FROM acquisition_requests ar
     LEFT JOIN users u ON u.id = ar.requested_by_user_id
     LEFT JOIN acquisition_votes av
       ON av.request_id = ar.id AND av.user_id = ?
     ${whereSql}
     ORDER BY ${orderBySql}
     LIMIT ? OFFSET ?`,
    [userId, ...params, limit, offset]
  );

  return {
    items: rows.map(formatAcquisitionRequest),
    pagination: { page, limit, total, totalPages, sort: sortKey },
  };
}

/**
 * Fetches a single acquisition request row enriched with requester name and user_voted.
 * @param {number} requestId
 * @param {number} userId
 * @param {import("mysql2/promise").Pool|import("mysql2/promise").PoolConnection} conn
 */
async function fetchAcquisitionRequestById(requestId, userId, conn = db) {
  const [rows] = await conn.query(
    `SELECT
       ar.id,
       ar.title,
       ar.author,
       ar.isbn,
       ar.category,
       ar.requested_by_user_id,
       u.full_name AS requester_name,
       ar.reason,
       ar.upvotes,
       ar.status,
       ar.review_notes,
       ar.created_at,
       ar.updated_at,
       CASE WHEN av.user_id IS NOT NULL THEN 1 ELSE 0 END AS user_voted
     FROM acquisition_requests ar
     LEFT JOIN users u ON u.id = ar.requested_by_user_id
     LEFT JOIN acquisition_votes av
       ON av.request_id = ar.id AND av.user_id = ?
     WHERE ar.id = ?
     LIMIT 1`,
    [userId, requestId]
  );

  if (!rows.length) {
    throw new AppError("Acquisition request not found", 404, { code: "NOT_FOUND" });
  }

  return formatAcquisitionRequest(rows[0]);
}

/**
 * Creates a new patron/staff book acquisition suggestion.
 * @param {{ title: string, author?: string|null, isbn?: string|null, category?: string|null, reason?: string|null }} payload
 * @param {{ actorUserId: number, actorRole?: string|null, ipAddress?: string|null, requestId?: string|null }} auditCtx
 */
async function createAcquisitionRequest(payload, auditCtx) {
  const title = String(payload.title).trim();
  const author = normalizeOptionalText(payload.author);
  const isbn = normalizeOptionalText(payload.isbn);
  const category = normalizeOptionalText(payload.category);
  const reason = normalizeOptionalText(payload.reason);

  return db.withTransaction(async (conn) => {
    const [result] = await conn.query(
      `INSERT INTO acquisition_requests
         (title, author, isbn, category, requested_by_user_id, reason, upvotes, status)
       VALUES (?, ?, ?, ?, ?, ?, 0, 'SUBMITTED')`,
      [title, author, isbn, category, auditCtx.actorUserId, reason]
    );

    const created = await fetchAcquisitionRequestById(
      result.insertId,
      auditCtx.actorUserId,
      conn
    );

    await recordAudit(
      {
        ...auditCtx,
        action: "ACQUISITION_REQUEST_CREATED",
        entityType: "acquisition_requests",
        entityId: String(created.id),
        before: null,
        after: created,
      },
      conn
    );

    return created;
  });
}

/**
 * Atomically toggles the authenticated user's upvote on an acquisition request.
 * @param {number} requestId
 * @param {number} userId
 */
async function toggleAcquisitionVote(requestId, userId) {
  return db.withTransaction(async (conn) => {
    const [requestRows] = await conn.query(
      "SELECT id, upvotes FROM acquisition_requests WHERE id = ? FOR UPDATE",
      [requestId]
    );

    if (!requestRows.length) {
      throw new AppError("Acquisition request not found", 404, { code: "NOT_FOUND" });
    }

    const [voteRows] = await conn.query(
      "SELECT request_id FROM acquisition_votes WHERE request_id = ? AND user_id = ? FOR UPDATE",
      [requestId, userId]
    );

    let userVoted;
    if (voteRows.length > 0) {
      await conn.query(
        "DELETE FROM acquisition_votes WHERE request_id = ? AND user_id = ?",
        [requestId, userId]
      );
      await conn.query(
        "UPDATE acquisition_requests SET upvotes = GREATEST(upvotes - 1, 0) WHERE id = ?",
        [requestId]
      );
      userVoted = false;
    } else {
      await conn.query(
        "INSERT INTO acquisition_votes (request_id, user_id) VALUES (?, ?)",
        [requestId, userId]
      );
      await conn.query(
        "UPDATE acquisition_requests SET upvotes = upvotes + 1 WHERE id = ?",
        [requestId]
      );
      userVoted = true;
    }

    const [updatedRows] = await conn.query(
      "SELECT id, upvotes, status FROM acquisition_requests WHERE id = ? LIMIT 1",
      [requestId]
    );

    return {
      id: Number(updatedRows[0].id),
      request_id: Number(updatedRows[0].id),
      upvotes: Number(updatedRows[0].upvotes ?? 0),
      status: updatedRows[0].status,
      user_voted: userVoted,
    };
  });
}

/**
 * Updates acquisition request review status and notes, recording an audit entry.
 * @param {number} requestId
 * @param {{ status?: string, review_notes?: string|null }} payload
 * @param {{ actorUserId: number, actorRole?: string|null, ipAddress?: string|null, requestId?: string|null }} auditCtx
 */
async function updateAcquisitionRequestStatus(requestId, payload, auditCtx) {
  return db.withTransaction(async (conn) => {
    const [existingRows] = await conn.query(
      "SELECT * FROM acquisition_requests WHERE id = ? FOR UPDATE",
      [requestId]
    );

    if (!existingRows.length) {
      throw new AppError("Acquisition request not found", 404, { code: "NOT_FOUND" });
    }

    const before = existingRows[0];
    const nextStatus = payload.status !== undefined ? payload.status : before.status;
    const nextNotes =
      payload.review_notes !== undefined
        ? normalizeOptionalText(payload.review_notes)
        : before.review_notes;

    await conn.query(
      `UPDATE acquisition_requests
       SET status = ?, review_notes = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nextStatus, nextNotes, requestId]
    );

    const updated = await fetchAcquisitionRequestById(
      requestId,
      auditCtx.actorUserId,
      conn
    );

    await recordAudit(
      {
        ...auditCtx,
        action: "ACQUISITION_REQUEST_UPDATED",
        entityType: "acquisition_requests",
        entityId: String(requestId),
        before,
        after: updated,
      },
      conn
    );

    return updated;
  });
}

/**
 * Lists published reviews, aggregate average rating, and total review count for a book.
 * @param {string|number} bookIdentifier
 */
async function getPublicBookReviews(bookIdentifier) {
  const bookId = await resolveBookId(bookIdentifier);

  const [reviews] = await db.query(
    `SELECT
       r.id,
       r.book_id,
       r.user_id,
       u.full_name AS reviewer_name,
       r.rating,
       r.review_text,
       r.status,
       r.created_at
     FROM book_reviews r
     LEFT JOIN users u ON u.id = r.user_id
     WHERE r.book_id = ? AND r.status = 'PUBLISHED'
     ORDER BY r.created_at DESC, r.id DESC`,
    [bookId]
  );

  const [[stats]] = await db.query(
    `SELECT
       COUNT(*) AS review_count,
       COALESCE(AVG(rating), 0) AS average_rating
     FROM book_reviews
     WHERE book_id = ? AND status = 'PUBLISHED'`,
    [bookId]
  );

  const reviewCount = Number(stats?.review_count ?? 0);
  const averageRating =
    reviewCount > 0 ? Number(Number(stats.average_rating).toFixed(2)) : 0;

  return {
    book_id: bookId,
    average_rating: averageRating,
    review_count: reviewCount,
    reviews: reviews.map((row) => ({
      id: Number(row.id),
      book_id: Number(row.book_id),
      user_id: Number(row.user_id),
      reviewer_name: row.reviewer_name ?? null,
      rating: Number(row.rating),
      review_text: row.review_text ?? null,
      status: row.status,
      created_at: row.created_at,
    })),
  };
}

/**
 * Creates a patron/staff book review and rating.
 * @param {string|number} bookIdentifier
 * @param {{ rating: number, review_text?: string|null }} payload
 * @param {{ actorUserId: number, actorRole?: string|null, ipAddress?: string|null, requestId?: string|null }} auditCtx
 */
async function createBookReview(bookIdentifier, payload, auditCtx) {
  const reviewText = normalizeOptionalText(payload.review_text);

  return db.withTransaction(async (conn) => {
    const bookId = await resolveBookId(bookIdentifier, conn);

    const [result] = await conn.query(
      `INSERT INTO book_reviews (book_id, user_id, rating, review_text, status)
       VALUES (?, ?, ?, ?, 'PUBLISHED')`,
      [bookId, auditCtx.actorUserId, payload.rating, reviewText]
    );

    const [rows] = await conn.query(
      `SELECT
         r.id,
         r.book_id,
         r.user_id,
         u.full_name AS reviewer_name,
         r.rating,
         r.review_text,
         r.status,
         r.created_at
       FROM book_reviews r
       LEFT JOIN users u ON u.id = r.user_id
       WHERE r.id = ?
       LIMIT 1`,
      [result.insertId]
    );

    const created = {
      ...rows[0],
      id: Number(rows[0].id),
      book_id: Number(rows[0].book_id),
      user_id: Number(rows[0].user_id),
      rating: Number(rows[0].rating),
    };

    await recordAudit(
      {
        ...auditCtx,
        action: "BOOK_REVIEW_CREATED",
        entityType: "book_reviews",
        entityId: String(created.id),
        before: null,
        after: created,
      },
      conn
    );

    return created;
  });
}

/**
 * Moderates a book review status between PUBLISHED and HIDDEN.
 * @param {number} reviewId
 * @param {'PUBLISHED'|'HIDDEN'} status
 * @param {{ actorUserId: number, actorRole?: string|null, ipAddress?: string|null, requestId?: string|null }} auditCtx
 */
async function moderateBookReview(reviewId, status, auditCtx) {
  return db.withTransaction(async (conn) => {
    const [existingRows] = await conn.query(
      "SELECT * FROM book_reviews WHERE id = ? FOR UPDATE",
      [reviewId]
    );

    if (!existingRows.length) {
      throw new AppError("Review not found", 404, { code: "NOT_FOUND" });
    }

    const before = existingRows[0];
    await conn.query("UPDATE book_reviews SET status = ? WHERE id = ?", [
      status,
      reviewId,
    ]);

    const [rows] = await conn.query(
      `SELECT
         r.id,
         r.book_id,
         r.user_id,
         u.full_name AS reviewer_name,
         r.rating,
         r.review_text,
         r.status,
         r.created_at
       FROM book_reviews r
       LEFT JOIN users u ON u.id = r.user_id
       WHERE r.id = ?
       LIMIT 1`,
      [reviewId]
    );

    const updated = {
      ...rows[0],
      id: Number(rows[0].id),
      book_id: Number(rows[0].book_id),
      user_id: Number(rows[0].user_id),
      rating: Number(rows[0].rating),
    };

    await recordAudit(
      {
        ...auditCtx,
        action: "BOOK_REVIEW_MODERATED",
        entityType: "book_reviews",
        entityId: String(reviewId),
        before,
        after: updated,
      },
      conn
    );

    return updated;
  });
}

/**
 * Maps an inventory audit DB row with aggregate counts into its API shape.
 * @param {Record<string, any>} row
 * @returns {Record<string, any>}
 */
function formatInventoryAudit(row) {
  return {
    id: Number(row.id),
    branch_id: row.branch_id !== null && row.branch_id !== undefined ? Number(row.branch_id) : null,
    branch_code: row.branch_code ?? null,
    branch_name: row.branch_name ?? null,
    title: row.title,
    scope_category: row.scope_category ?? null,
    status: row.status,
    started_by_user_id: Number(row.started_by_user_id),
    started_by_name: row.started_by_name ?? null,
    started_at: row.started_at,
    completed_at: row.completed_at ?? null,
    scan_count: Number(row.scan_count ?? 0),
    found_count: Number(row.found_count ?? 0),
    misplaced_count: Number(row.misplaced_count ?? 0),
    unexpected_count: Number(row.unexpected_count ?? 0),
  };
}

/**
 * Fetches a single inventory audit record with branch, starter, and scan counts.
 * @param {number} auditId
 * @param {import("mysql2/promise").Pool|import("mysql2/promise").PoolConnection} [conn]
 */
async function fetchInventoryAuditById(auditId, conn = db) {
  const [rows] = await conn.query(
    `SELECT
       ia.id,
       ia.branch_id,
       b.code AS branch_code,
       b.name AS branch_name,
       ia.title,
       ia.scope_category,
       ia.status,
       ia.started_by_user_id,
       u.full_name AS started_by_name,
       ia.started_at,
       ia.completed_at,
       COUNT(ias.id) AS scan_count,
       COALESCE(SUM(CASE WHEN ias.discrepancy_status = 'FOUND' THEN 1 ELSE 0 END), 0) AS found_count,
       COALESCE(SUM(CASE WHEN ias.discrepancy_status = 'MISPLACED' THEN 1 ELSE 0 END), 0) AS misplaced_count,
       COALESCE(SUM(CASE WHEN ias.discrepancy_status = 'UNEXPECTED' THEN 1 ELSE 0 END), 0) AS unexpected_count
     FROM inventory_audits ia
     LEFT JOIN branches b ON b.id = ia.branch_id
     LEFT JOIN users u ON u.id = ia.started_by_user_id
     LEFT JOIN inventory_audit_scans ias ON ias.audit_id = ia.id
     WHERE ia.id = ?
     GROUP BY ia.id, b.code, b.name, u.full_name
     LIMIT 1`,
    [auditId]
  );

  if (!rows.length) {
    throw new AppError("Inventory audit not found", 404, { code: "NOT_FOUND" });
  }

  return formatInventoryAudit(rows[0]);
}

/**
 * Lists inventory stocktake audits with scan counts.
 * @param {{ page?: number, limit?: number, status?: string, branch_id?: number }} filters
 */
async function listInventoryAudits(filters = {}) {
  const { page, limit, offset } = normalizePagination(filters);
  const whereClauses = [];
  const params = [];

  if (filters.status) {
    whereClauses.push("ia.status = ?");
    params.push(filters.status);
  }
  if (filters.branch_id !== undefined && filters.branch_id !== null) {
    whereClauses.push("ia.branch_id = ?");
    params.push(filters.branch_id);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const [[countRow]] = await db.query(
    `SELECT COUNT(*) AS total FROM inventory_audits ia ${whereSql}`,
    params
  );
  const total = Number(countRow?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const [rows] = await db.query(
    `SELECT
       ia.id,
       ia.branch_id,
       b.code AS branch_code,
       b.name AS branch_name,
       ia.title,
       ia.scope_category,
       ia.status,
       ia.started_by_user_id,
       u.full_name AS started_by_name,
       ia.started_at,
       ia.completed_at,
       COUNT(ias.id) AS scan_count,
       COALESCE(SUM(CASE WHEN ias.discrepancy_status = 'FOUND' THEN 1 ELSE 0 END), 0) AS found_count,
       COALESCE(SUM(CASE WHEN ias.discrepancy_status = 'MISPLACED' THEN 1 ELSE 0 END), 0) AS misplaced_count,
       COALESCE(SUM(CASE WHEN ias.discrepancy_status = 'UNEXPECTED' THEN 1 ELSE 0 END), 0) AS unexpected_count
     FROM inventory_audits ia
     LEFT JOIN branches b ON b.id = ia.branch_id
     LEFT JOIN users u ON u.id = ia.started_by_user_id
     LEFT JOIN inventory_audit_scans ias ON ias.audit_id = ia.id
     ${whereSql}
     GROUP BY ia.id, b.code, b.name, u.full_name
     ORDER BY ia.started_at DESC, ia.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    items: rows.map(formatInventoryAudit),
    pagination: { page, limit, total, totalPages, sort: "started_at:desc" },
  };
}

/**
 * Starts a new physical inventory stocktake audit session.
 * @param {{ title: string, branch_id?: number|null, scope_category?: string|null }} payload
 * @param {{ actorUserId: number, actorRole?: string|null, ipAddress?: string|null, requestId?: string|null }} auditCtx
 */
async function startInventoryAudit(payload, auditCtx) {
  const title = String(payload.title).trim();
  const branchId = payload.branch_id ? Number(payload.branch_id) : 1;
  const scopeCategory = normalizeOptionalText(payload.scope_category);

  return db.withTransaction(async (conn) => {
    const [branchRows] = await conn.query(
      "SELECT id FROM branches WHERE id = ? LIMIT 1",
      [branchId]
    );
    if (!branchRows.length) {
      throw new AppError("Branch not found", 404, { code: "BRANCH_NOT_FOUND" });
    }

    const [result] = await conn.query(
      `INSERT INTO inventory_audits
         (branch_id, title, scope_category, status, started_by_user_id)
       VALUES (?, ?, ?, 'IN_PROGRESS', ?)`,
      [branchId, title, scopeCategory, auditCtx.actorUserId]
    );

    const created = await fetchInventoryAuditById(result.insertId, conn);

    await recordAudit(
      {
        ...auditCtx,
        action: "INVENTORY_AUDIT_STARTED",
        entityType: "inventory_audits",
        entityId: String(created.id),
        before: null,
        after: created,
      },
      conn
    );

    return created;
  });
}

/**
 * Classifies a scanned book copy against an audit session's scope and copy status.
 * @param {Record<string, any>} audit
 * @param {Record<string, any>|null} copy
 * @returns {'FOUND'|'MISPLACED'|'UNEXPECTED'}
 */
function classifyScannedCopy(audit, copy) {
  if (!copy || copy.copy_status !== "AVAILABLE") {
    return "UNEXPECTED";
  }

  const branchMatches =
    audit.branch_id === null ||
    audit.branch_id === undefined ||
    Number(copy.branch_id) === Number(audit.branch_id);

  const scopeCategory = normalizeOptionalText(audit.scope_category);
  const copyCategory = normalizeOptionalText(copy.book_category);
  const categoryMatches =
    !scopeCategory ||
    (copyCategory !== null &&
      copyCategory.toLowerCase() === scopeCategory.toLowerCase());

  return branchMatches && categoryMatches ? "FOUND" : "MISPLACED";
}

/**
 * Records a scanned barcode in an active stocktake audit and classifies discrepancies.
 * @param {number} auditId
 * @param {string} rawBarcode
 * @param {number} scannerUserId
 */
async function scanBarcodeInAudit(auditId, rawBarcode, scannerUserId) {
  const barcode = String(rawBarcode).trim();

  return db.withTransaction(async (conn) => {
    const [auditRows] = await conn.query(
      "SELECT * FROM inventory_audits WHERE id = ? FOR UPDATE",
      [auditId]
    );
    if (!auditRows.length) {
      throw new AppError("Inventory audit not found", 404, { code: "NOT_FOUND" });
    }

    const audit = auditRows[0];
    if (audit.status !== "IN_PROGRESS") {
      throw new AppError(
        "Cannot record scans for a completed inventory audit",
        409,
        { code: "AUDIT_ALREADY_COMPLETED" }
      );
    }

    const [copyRows] = await conn.query(
      `SELECT
         bc.id AS copy_id,
         bc.book_id,
         bc.branch_id,
         bc.barcode,
         bc.shelf_location,
         bc.condition_grade,
         bc.status AS copy_status,
         bk.title AS book_title,
         bk.author AS book_author,
         bk.category AS book_category
       FROM book_copies bc
       INNER JOIN books bk ON bk.id = bc.book_id
       WHERE bc.barcode = ?
       LIMIT 1`,
      [barcode]
    );

    const copy = copyRows.length ? copyRows[0] : null;
    const copyId = copy ? Number(copy.copy_id) : null;
    const discrepancyStatus = classifyScannedCopy(audit, copy);

    // Deduplicate repeated scans of the same barcode within a single audit session
    const [existingScanRows] = await conn.query(
      `SELECT id FROM inventory_audit_scans
       WHERE audit_id = ? AND scanned_barcode = ?
       FOR UPDATE`,
      [auditId, barcode]
    );

    let scanId;
    let alreadyScanned = false;
    if (existingScanRows.length > 0) {
      scanId = Number(existingScanRows[0].id);
      alreadyScanned = true;
      await conn.query(
        `UPDATE inventory_audit_scans
         SET copy_id = ?, discrepancy_status = ?, scanned_by_user_id = ?, scanned_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [copyId, discrepancyStatus, scannerUserId, scanId]
      );
    } else {
      const [insertResult] = await conn.query(
        `INSERT INTO inventory_audit_scans
           (audit_id, copy_id, scanned_barcode, discrepancy_status, scanned_by_user_id)
         VALUES (?, ?, ?, ?, ?)`,
        [auditId, copyId, barcode, discrepancyStatus, scannerUserId]
      );
      scanId = Number(insertResult.insertId);
    }

    const [scanRows] = await conn.query(
      `SELECT
         ias.id,
         ias.audit_id,
         ias.copy_id,
         ias.scanned_barcode,
         ias.discrepancy_status,
         ias.scanned_by_user_id,
         u.full_name AS scanned_by_name,
         ias.scanned_at
       FROM inventory_audit_scans ias
       LEFT JOIN users u ON u.id = ias.scanned_by_user_id
       WHERE ias.id = ?
       LIMIT 1`,
      [scanId]
    );

    const scanRow = scanRows[0];
    return {
      id: Number(scanRow.id),
      audit_id: Number(scanRow.audit_id),
      copy_id: scanRow.copy_id !== null ? Number(scanRow.copy_id) : null,
      scanned_barcode: scanRow.scanned_barcode,
      discrepancy_status: scanRow.discrepancy_status,
      scanned_by_user_id: Number(scanRow.scanned_by_user_id),
      scanned_by_name: scanRow.scanned_by_name ?? null,
      scanned_at: scanRow.scanned_at,
      already_scanned: alreadyScanned,
      book_id: copy ? Number(copy.book_id) : null,
      book_title: copy?.book_title ?? null,
      book_author: copy?.book_author ?? null,
      book_category: copy?.book_category ?? null,
      copy_branch_id: copy ? Number(copy.branch_id) : null,
      copy_status: copy?.copy_status ?? null,
      shelf_location: copy?.shelf_location ?? null,
    };
  });
}

/**
 * Marks an in-progress stocktake audit session as COMPLETED.
 * @param {number} auditId
 * @param {{ actorUserId: number, actorRole?: string|null, ipAddress?: string|null, requestId?: string|null }} auditCtx
 */
async function completeInventoryAudit(auditId, auditCtx) {
  return db.withTransaction(async (conn) => {
    const [existingRows] = await conn.query(
      "SELECT * FROM inventory_audits WHERE id = ? FOR UPDATE",
      [auditId]
    );
    if (!existingRows.length) {
      throw new AppError("Inventory audit not found", 404, { code: "NOT_FOUND" });
    }

    const before = existingRows[0];
    if (before.status === "COMPLETED") {
      throw new AppError("Inventory audit is already completed", 409, {
        code: "AUDIT_ALREADY_COMPLETED",
      });
    }

    await conn.query(
      `UPDATE inventory_audits
       SET status = 'COMPLETED', completed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [auditId]
    );

    const updated = await fetchInventoryAuditById(auditId, conn);

    await recordAudit(
      {
        ...auditCtx,
        action: "INVENTORY_AUDIT_COMPLETED",
        entityType: "inventory_audits",
        entityId: String(auditId),
        before,
        after: updated,
      },
      conn
    );

    return updated;
  });
}

/**
 * Builds the full discrepancy reconciliation report for a stocktake audit.
 * @param {number} auditId
 */
async function getInventoryAuditReport(auditId) {
  const audit = await fetchInventoryAuditById(auditId);

  const [scanRows] = await db.query(
    `SELECT
       ias.id,
       ias.audit_id,
       ias.copy_id,
       ias.scanned_barcode,
       ias.discrepancy_status,
       ias.scanned_by_user_id,
       u.full_name AS scanned_by_name,
       ias.scanned_at,
       bc.book_id,
       bc.branch_id AS copy_branch_id,
       bc.shelf_location,
       bc.condition_grade,
       bc.status AS copy_status,
       bk.title AS book_title,
       bk.author AS book_author,
       bk.category AS book_category,
       bk.isbn AS book_isbn
     FROM inventory_audit_scans ias
     LEFT JOIN users u ON u.id = ias.scanned_by_user_id
     LEFT JOIN book_copies bc ON bc.id = ias.copy_id
     LEFT JOIN books bk ON bk.id = bc.book_id
     WHERE ias.audit_id = ?
     ORDER BY ias.scanned_at DESC, ias.id DESC`,
    [auditId]
  );

  const found = [];
  const misplaced = [];
  const unexpected = [];

  for (const row of scanRows) {
    const item = {
      id: Number(row.id),
      audit_id: Number(row.audit_id),
      copy_id: row.copy_id !== null ? Number(row.copy_id) : null,
      scanned_barcode: row.scanned_barcode,
      discrepancy_status: row.discrepancy_status,
      scanned_by_user_id: Number(row.scanned_by_user_id),
      scanned_by_name: row.scanned_by_name ?? null,
      scanned_at: row.scanned_at,
      book_id: row.book_id !== null ? Number(row.book_id) : null,
      book_title: row.book_title ?? null,
      book_author: row.book_author ?? null,
      book_category: row.book_category ?? null,
      book_isbn: row.book_isbn ?? null,
      copy_branch_id:
        row.copy_branch_id !== null ? Number(row.copy_branch_id) : null,
      shelf_location: row.shelf_location ?? null,
      condition_grade: row.condition_grade ?? null,
      copy_status: row.copy_status ?? null,
    };

    if (item.discrepancy_status === "FOUND") {
      found.push(item);
    } else if (item.discrepancy_status === "MISPLACED") {
      misplaced.push(item);
    } else {
      unexpected.push(item);
    }
  }

  const missingWhere = ["bc.status = 'AVAILABLE'", "bk.deleted_at IS NULL"];
  const missingParams = [auditId];

  if (audit.branch_id !== null && audit.branch_id !== undefined) {
    missingWhere.push("bc.branch_id = ?");
    missingParams.push(audit.branch_id);
  }
  if (audit.scope_category) {
    missingWhere.push("LOWER(TRIM(bk.category)) = LOWER(TRIM(?))");
    missingParams.push(audit.scope_category);
  }

  const [missingRows] = await db.query(
    `SELECT
       bc.id AS copy_id,
       bc.book_id,
       bc.branch_id,
       bc.barcode,
       bc.shelf_location,
       bc.condition_grade,
       bc.status AS copy_status,
       bk.title AS book_title,
       bk.author AS book_author,
       bk.category AS book_category,
       bk.isbn AS book_isbn
     FROM book_copies bc
     INNER JOIN books bk ON bk.id = bc.book_id
     WHERE NOT EXISTS (
       SELECT 1 FROM inventory_audit_scans ias
       WHERE ias.audit_id = ?
         AND (ias.copy_id = bc.id OR ias.scanned_barcode = bc.barcode)
     )
     AND ${missingWhere.join(" AND ")}
     ORDER BY bc.shelf_location ASC, bc.barcode ASC`,
    missingParams
  );

  const missing = missingRows.map((row) => ({
    copy_id: Number(row.copy_id),
    book_id: Number(row.book_id),
    branch_id: Number(row.branch_id),
    barcode: row.barcode,
    shelf_location: row.shelf_location ?? null,
    condition_grade: row.condition_grade,
    copy_status: row.copy_status,
    book_title: row.book_title,
    book_author: row.book_author,
    book_category: row.book_category ?? null,
    book_isbn: row.book_isbn ?? null,
  }));

  return {
    audit,
    summary: {
      expected_count: found.length + missing.length,
      scanned_count: scanRows.length,
      found_count: found.length,
      misplaced_count: misplaced.length,
      unexpected_count: unexpected.length,
      missing_count: missing.length,
    },
    found,
    misplaced,
    unexpected,
    missing,
  };
}

module.exports = {
  listAcquisitionRequests,
  createAcquisitionRequest,
  toggleAcquisitionVote,
  updateAcquisitionRequestStatus,
  getPublicBookReviews,
  createBookReview,
  moderateBookReview,
  listInventoryAudits,
  startInventoryAudit,
  scanBarcodeInAudit,
  completeInventoryAudit,
  getInventoryAuditReport,
  classifyScannedCopy,
};
