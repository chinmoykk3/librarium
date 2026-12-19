const crypto = require("crypto");
const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");
const { recordAudit } = require("../../services/auditService");

const ALLOWED_TRANSFER_STATUSES = new Set([
  "REQUESTED",
  "DISPATCHED",
  "IN_TRANSIT",
  "RECEIVED",
  "CANCELLED",
]);

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, "\\$&");
}

function normalizeOptionalString(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
}

async function syncBookAvailableCount(conn, bookId) {
  await conn.query(
    `
    UPDATE books
    SET available = (
      SELECT COUNT(*)
      FROM book_copies
      WHERE book_id = ? AND status = 'AVAILABLE'
    )
    WHERE id = ?
    `,
    [bookId, bookId]
  );
}

async function listTransfers(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const conditions = [];
  const params = [];

  if (query.status) {
    const status = String(query.status).trim().toUpperCase();
    if (!ALLOWED_TRANSFER_STATUSES.has(status)) {
      throw new AppError(`Invalid transfer status filter: ${status}`, 400, {
        code: "VALIDATION_ERROR",
      });
    }
    conditions.push("t.status = ?");
    params.push(status);
  }

  if (query.branch_id) {
    const branchId = Number(query.branch_id);
    if (!Number.isInteger(branchId) || branchId <= 0) {
      throw new AppError("branch_id must be a positive integer", 400, {
        code: "VALIDATION_ERROR",
      });
    }
    conditions.push("(t.from_branch_id = ? OR t.to_branch_id = ?)");
    params.push(branchId, branchId);
  }

  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    conditions.push(
      "(t.transfer_code LIKE ? OR bc.barcode LIKE ? OR bk.title LIKE ? OR fb.name LIKE ? OR tb.name LIKE ?)"
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const [[countRow]] = await db.query(
    `
    SELECT COUNT(*) AS total
    FROM interlibrary_transfers t
    JOIN book_copies bc ON bc.id = t.copy_id
    JOIN books bk ON bk.id = t.book_id
    JOIN branches fb ON fb.id = t.from_branch_id
    JOIN branches tb ON tb.id = t.to_branch_id
    ${whereSql}
    `,
    params
  );
  const total = Number(countRow?.total || 0);

  const [rows] = await db.query(
    `
    SELECT
      t.*,
      bc.barcode AS copy_barcode,
      bc.shelf_location,
      bc.condition_grade,
      bc.status AS copy_status,
      bk.title AS book_title,
      bk.author AS book_author,
      bk.isbn AS book_isbn,
      fb.code AS from_branch_code,
      fb.name AS from_branch_name,
      tb.code AS to_branch_code,
      tb.name AS to_branch_name,
      ru.full_name AS requested_by_name,
      du.full_name AS dispatched_by_name,
      rcu.full_name AS received_by_name
    FROM interlibrary_transfers t
    JOIN book_copies bc ON bc.id = t.copy_id
    JOIN books bk ON bk.id = t.book_id
    JOIN branches fb ON fb.id = t.from_branch_id
    JOIN branches tb ON tb.id = t.to_branch_id
    LEFT JOIN users ru ON ru.id = t.requested_by_user_id
    LEFT JOIN users du ON du.id = t.dispatched_by_user_id
    LEFT JOIN users rcu ON rcu.id = t.received_by_user_id
    ${whereSql}
    ORDER BY
      FIELD(t.status, 'REQUESTED', 'DISPATCHED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'),
      t.id DESC
    LIMIT ? OFFSET ?
    `,
    [...params, limit, offset]
  );

  return {
    items: rows,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      sort: "id:desc",
    },
  };
}

async function createTransfer(payload = {}, actor = {}) {
  const copyId = payload.copy_id ? Number(payload.copy_id) : null;
  const copyBarcode = normalizeOptionalString(payload.copy_barcode);
  const toBranchId = Number(payload.to_branch_id);
  const reason = normalizeOptionalString(payload.reason);
  const trackingNote = normalizeOptionalString(payload.tracking_note);

  if (!copyId && !copyBarcode) {
    throw new AppError("copy_id or copy_barcode is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }
  if (!Number.isInteger(toBranchId) || toBranchId <= 0) {
    throw new AppError("to_branch_id must be a positive integer", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  return db.withTransaction(async (conn) => {
    const whereCol = copyBarcode ? "bc.barcode = ?" : "bc.id = ?";
    const whereVal = copyBarcode || copyId;

    const [[copy]] = await conn.query(
      `
      SELECT bc.*, bk.title AS book_title
      FROM book_copies bc
      JOIN books bk ON bk.id = bc.book_id
      WHERE ${whereCol}
      FOR UPDATE
      `,
      [whereVal]
    );

    if (!copy) {
      throw new AppError("Book copy not found", 404, { code: "COPY_NOT_FOUND" });
    }

    if (String(copy.status).toUpperCase() !== "AVAILABLE") {
      throw new AppError(
        `Copy ${copy.barcode} is ${copy.status} and cannot be transferred`,
        409,
        { code: "COPY_NOT_AVAILABLE" }
      );
    }

    if (Number(copy.branch_id) === toBranchId) {
      throw new AppError(
        "Destination branch must differ from the copy's current branch",
        400,
        { code: "SAME_BRANCH_TRANSFER" }
      );
    }

    const [[toBranch]] = await conn.query(
      "SELECT id, code, name, is_active FROM branches WHERE id = ?",
      [toBranchId]
    );
    if (!toBranch || !toBranch.is_active) {
      throw new AppError("Destination branch not found or inactive", 404, {
        code: "BRANCH_NOT_FOUND",
      });
    }

    const year = new Date().getUTCFullYear();
    const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
    const transferCode = `TRF-${year}-${rand}`;

    const [insertRes] = await conn.query(
      `
      INSERT INTO interlibrary_transfers (
        transfer_code,
        copy_id,
        book_id,
        from_branch_id,
        to_branch_id,
        requested_by_user_id,
        status,
        reason,
        tracking_note
      ) VALUES (?, ?, ?, ?, ?, ?, 'REQUESTED', ?, ?)
      `,
      [
        transferCode,
        copy.id,
        copy.book_id,
        copy.branch_id,
        toBranchId,
        actor.userId ?? null,
        reason,
        trackingNote,
      ]
    );

    await conn.query(
      "UPDATE book_copies SET status = 'IN_TRANSIT' WHERE id = ?",
      [copy.id]
    );
    await syncBookAvailableCount(conn, copy.book_id);

    const [[created]] = await conn.query(
      `
      SELECT
        t.*,
        bc.barcode AS copy_barcode,
        bk.title AS book_title,
        fb.name AS from_branch_name,
        tb.name AS to_branch_name
      FROM interlibrary_transfers t
      JOIN book_copies bc ON bc.id = t.copy_id
      JOIN books bk ON bk.id = t.book_id
      JOIN branches fb ON fb.id = t.from_branch_id
      JOIN branches tb ON tb.id = t.to_branch_id
      WHERE t.id = ?
      `,
      [insertRes.insertId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "TRANSFER_REQUESTED",
        entityType: "interlibrary_transfers",
        entityId: String(created.id),
        after: created,
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return created;
  });
}

async function dispatchTransfer(transferId, payload = {}, actor = {}) {
  const numericId = Number(transferId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError("Invalid transfer id", 400, { code: "VALIDATION_ERROR" });
  }

  const nextStatus =
    String(payload.status || "IN_TRANSIT").trim().toUpperCase() === "DISPATCHED"
      ? "DISPATCHED"
      : "IN_TRANSIT";
  const trackingNote = normalizeOptionalString(payload.tracking_note);

  return db.withTransaction(async (conn) => {
    const [[existing]] = await conn.query(
      "SELECT * FROM interlibrary_transfers WHERE id = ? FOR UPDATE",
      [numericId]
    );
    if (!existing) {
      throw new AppError("Transfer not found", 404, { code: "TRANSFER_NOT_FOUND" });
    }
    if (!["REQUESTED", "DISPATCHED"].includes(existing.status)) {
      throw new AppError(
        `Cannot dispatch transfer in status ${existing.status}`,
        409,
        { code: "INVALID_TRANSFER_STATE" }
      );
    }

    await conn.query(
      `
      UPDATE interlibrary_transfers
      SET
        status = ?,
        dispatched_by_user_id = ?,
        dispatched_at = COALESCE(dispatched_at, NOW()),
        tracking_note = COALESCE(?, tracking_note)
      WHERE id = ?
      `,
      [nextStatus, actor.userId ?? null, trackingNote, numericId]
    );

    const [[updated]] = await conn.query(
      "SELECT * FROM interlibrary_transfers WHERE id = ?",
      [numericId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "TRANSFER_DISPATCHED",
        entityType: "interlibrary_transfers",
        entityId: String(numericId),
        before: { status: existing.status },
        after: { status: updated.status, tracking_note: updated.tracking_note },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return updated;
  });
}

async function receiveTransfer(transferId, payload = {}, actor = {}) {
  const numericId = Number(transferId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError("Invalid transfer id", 400, { code: "VALIDATION_ERROR" });
  }

  const shelfLocation = normalizeOptionalString(payload.shelf_location);
  const trackingNote = normalizeOptionalString(payload.tracking_note);

  return db.withTransaction(async (conn) => {
    const [[existing]] = await conn.query(
      `
      SELECT t.*, bc.barcode AS copy_barcode, bk.title AS book_title, tb.name AS to_branch_name
      FROM interlibrary_transfers t
      JOIN book_copies bc ON bc.id = t.copy_id
      JOIN books bk ON bk.id = t.book_id
      JOIN branches tb ON tb.id = t.to_branch_id
      WHERE t.id = ?
      FOR UPDATE
      `,
      [numericId]
    );

    if (!existing) {
      throw new AppError("Transfer not found", 404, { code: "TRANSFER_NOT_FOUND" });
    }
    if (!["REQUESTED", "DISPATCHED", "IN_TRANSIT"].includes(existing.status)) {
      throw new AppError(
        `Transfer is already ${existing.status}`,
        409,
        { code: "INVALID_TRANSFER_STATE" }
      );
    }

    // Check oldest queued reservation at destination branch (or any queued reservation for this title)
    const [holds] = await conn.query(
      `
      SELECT r.id, r.member_id, m.user_id, m.full_name
      FROM reservations r
      JOIN members m ON m.id = r.member_id
      WHERE r.book_id = ? AND r.status = 'QUEUED'
      ORDER BY (r.pickup_branch_id = ?) DESC, r.queue_position ASC, r.id ASC
      LIMIT 1
      FOR UPDATE
      `,
      [existing.book_id, existing.to_branch_id]
    );

    let nextCopyStatus = "AVAILABLE";
    let fulfilledHold = null;

    if (holds.length > 0) {
      fulfilledHold = holds[0];
      nextCopyStatus = "RESERVED";
      await conn.query(
        `
        UPDATE reservations
        SET
          status = 'READY',
          assigned_copy_id = ?,
          ready_at = NOW(),
          expires_at = DATE_ADD(NOW(), INTERVAL 48 HOUR)
        WHERE id = ?
        `,
        [existing.copy_id, fulfilledHold.id]
      );

      try {
        await conn.query(
          `
          INSERT INTO notifications (user_id, title, message, type)
          VALUES (?, ?, ?, 'hold')
          `,
          [
            fulfilledHold.user_id || null,
            `Hold Ready: "${existing.book_title}"`,
            `Copy ${existing.copy_barcode} arrived at ${existing.to_branch_name} and is reserved for ${fulfilledHold.full_name} for 48 hours.`,
          ]
        );
      } catch {
        // Non-blocking notification insert
      }
    }

    await conn.query(
      `
      UPDATE book_copies
      SET
        branch_id = ?,
        status = ?,
        shelf_location = COALESCE(?, shelf_location)
      WHERE id = ?
      `,
      [existing.to_branch_id, nextCopyStatus, shelfLocation, existing.copy_id]
    );
    await syncBookAvailableCount(conn, existing.book_id);

    await conn.query(
      `
      UPDATE interlibrary_transfers
      SET
        status = 'RECEIVED',
        received_by_user_id = ?,
        received_at = NOW(),
        tracking_note = COALESCE(?, tracking_note)
      WHERE id = ?
      `,
      [actor.userId ?? null, trackingNote, numericId]
    );

    const [[updated]] = await conn.query(
      "SELECT * FROM interlibrary_transfers WHERE id = ?",
      [numericId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "TRANSFER_RECEIVED",
        entityType: "interlibrary_transfers",
        entityId: String(numericId),
        before: { status: existing.status, branch_id: existing.from_branch_id },
        after: {
          status: "RECEIVED",
          branch_id: existing.to_branch_id,
          copy_status: nextCopyStatus,
          assigned_hold_id: fulfilledHold?.id ?? null,
        },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      transfer: updated,
      copy_status: nextCopyStatus,
      assigned_hold: fulfilledHold,
    };
  });
}

async function cancelTransfer(transferId, payload = {}, actor = {}) {
  const numericId = Number(transferId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError("Invalid transfer id", 400, { code: "VALIDATION_ERROR" });
  }

  const reason = normalizeOptionalString(payload.reason) || "Cancelled by operator";

  return db.withTransaction(async (conn) => {
    const [[existing]] = await conn.query(
      "SELECT * FROM interlibrary_transfers WHERE id = ? FOR UPDATE",
      [numericId]
    );
    if (!existing) {
      throw new AppError("Transfer not found", 404, { code: "TRANSFER_NOT_FOUND" });
    }
    if (!["REQUESTED", "DISPATCHED"].includes(existing.status)) {
      throw new AppError(
        `Cannot cancel transfer in status ${existing.status}`,
        409,
        { code: "INVALID_TRANSFER_STATE" }
      );
    }

    await conn.query(
      `
      UPDATE interlibrary_transfers
      SET status = 'CANCELLED', tracking_note = ?
      WHERE id = ?
      `,
      [reason, numericId]
    );

    await conn.query(
      "UPDATE book_copies SET status = 'AVAILABLE' WHERE id = ? AND status = 'IN_TRANSIT'",
      [existing.copy_id]
    );
    await syncBookAvailableCount(conn, existing.book_id);

    const [[updated]] = await conn.query(
      "SELECT * FROM interlibrary_transfers WHERE id = ?",
      [numericId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "TRANSFER_CANCELLED",
        entityType: "interlibrary_transfers",
        entityId: String(numericId),
        before: { status: existing.status },
        after: { status: "CANCELLED", reason },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return updated;
  });
}

module.exports = {
  listTransfers,
  createTransfer,
  dispatchTransfer,
  receiveTransfer,
  cancelTransfer,
};
