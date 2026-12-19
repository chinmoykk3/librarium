const crypto = require("crypto");
const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");

function normStr(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed === "" ? null : trimmed;
}

function getSigningSecret() {
  return process.env.DIGITAL_SIGNING_SECRET || process.env.JWT_SECRET || "librarium_digital_secret";
}

function signAssetToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyAssetToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    throw new AppError("Invalid digital access token", 401, {
      code: "INVALID_SIGNED_URL",
    });
  }
  const [encoded, providedSig] = token.split(".");
  if (!encoded || !providedSig) {
    throw new AppError("Invalid digital access token", 401, {
      code: "INVALID_SIGNED_URL",
    });
  }
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(expectedSig, "utf8");
  const b = Buffer.from(providedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError("Invalid digital access signature", 401, {
      code: "INVALID_SIGNED_URL",
    });
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    throw new AppError("Malformed digital access payload", 401, {
      code: "INVALID_SIGNED_URL",
    });
  }

  if (!parsed.exp || Date.now() > Number(parsed.exp)) {
    throw new AppError("Digital access URL has expired", 401, {
      code: "SIGNED_URL_EXPIRED",
    });
  }
  return parsed;
}

// ==========================================
// Digital Assets & Short-Lived Signed URLs
// ==========================================

async function listBookAssets(bookId) {
  const [rows] = await db.query(
    `
    SELECT id, book_id, title, format, max_concurrent_seats, is_active, created_at
    FROM digital_assets
    WHERE book_id = ? AND is_active = 1
    ORDER BY id DESC
    `,
    [Number(bookId)]
  );
  return rows;
}

async function createBookAsset(bookId, payload = {}) {
  const title = normStr(payload.title);
  if (!title) {
    throw new AppError("Asset title is required", 400, { code: "VALIDATION_ERROR" });
  }
  const format = ["PDF", "EPUB", "AUDIO", "LINK"].includes(
    String(payload.format || "PDF").toUpperCase()
  )
    ? String(payload.format).toUpperCase()
    : "PDF";
  const storageKey = normStr(payload.storage_key);
  const externalUrl = normStr(payload.external_url);
  if (!storageKey && !externalUrl) {
    throw new AppError("storage_key or external_url is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const [res] = await db.query(
    `
    INSERT INTO digital_assets (book_id, title, format, storage_key, external_url, max_concurrent_seats, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
    `,
    [
      Number(bookId),
      title,
      format,
      storageKey,
      externalUrl,
      Math.max(1, Number.parseInt(payload.max_concurrent_seats, 10) || 10),
    ]
  );
  const [[created]] = await db.query("SELECT * FROM digital_assets WHERE id = ?", [res.insertId]);
  return created;
}

async function generateSignedAssetUrl(assetId, userId, ttlSeconds = 900) {
  const [[asset]] = await db.query(
    "SELECT * FROM digital_assets WHERE id = ? AND is_active = 1",
    [Number(assetId)]
  );
  if (!asset) {
    throw new AppError("Digital asset not found", 404, { code: "ASSET_NOT_FOUND" });
  }

  const ttl = Math.min(3600, Math.max(30, Number(ttlSeconds) || 900));
  const expMs = Date.now() + ttl * 1000;
  const token = signAssetToken({
    asset_id: asset.id,
    book_id: asset.book_id,
    user_id: userId,
    exp: expMs,
  });

  return {
    asset_id: asset.id,
    title: asset.title,
    format: asset.format,
    token,
    signed_url: `/api/v1/digital/access/${token}`,
    expires_at: new Date(expMs).toISOString(),
    expires_in_seconds: ttl,
  };
}

async function resolveSignedAssetAccess(token) {
  const claims = verifyAssetToken(token);
  const [[asset]] = await db.query(
    `
    SELECT da.*, bk.title AS book_title
    FROM digital_assets da
    JOIN books bk ON bk.id = da.book_id
    WHERE da.id = ? AND da.is_active = 1
    `,
    [Number(claims.asset_id)]
  );
  if (!asset) {
    throw new AppError("Digital asset no longer available", 404, {
      code: "ASSET_NOT_FOUND",
    });
  }

  return {
    asset: {
      id: asset.id,
      book_id: asset.book_id,
      book_title: asset.book_title,
      title: asset.title,
      format: asset.format,
      storage_key: asset.storage_key,
      external_url: asset.external_url,
    },
    granted_to_user_id: claims.user_id,
    expires_at: new Date(claims.exp).toISOString(),
  };
}

// ==========================================
// Course Reading Lists
// ==========================================

async function listReadingLists() {
  const [lists] = await db.query(
    `
    SELECT rl.*, u.full_name AS created_by_name
    FROM reading_lists rl
    LEFT JOIN users u ON u.id = rl.created_by_user_id
    ORDER BY rl.id DESC
    `
  );
  if (lists.length === 0) return [];

  const listIds = lists.map((l) => l.id);
  const [items] = await db.query(
    `
    SELECT
      rli.*,
      bk.title AS book_title,
      bk.author AS book_author,
      bk.isbn AS book_isbn,
      bk.available
    FROM reading_list_items rli
    JOIN books bk ON bk.id = rli.book_id
    WHERE rli.list_id IN (${listIds.map(() => "?").join(", ")})
    ORDER BY rli.sort_order ASC, rli.id ASC
    `,
    listIds
  );

  const byList = new Map();
  for (const item of items) {
    if (!byList.has(item.list_id)) byList.set(item.list_id, []);
    byList.get(item.list_id).push(item);
  }
  return lists.map((l) => ({ ...l, items: byList.get(l.id) || [] }));
}

async function createReadingList(payload = {}, userId = null) {
  const title = normStr(payload.title);
  if (!title) {
    throw new AppError("Reading list title is required", 400, { code: "VALIDATION_ERROR" });
  }
  const [res] = await db.query(
    `
    INSERT INTO reading_lists (title, department, semester, course_code, created_by_user_id, is_public)
    VALUES (?, ?, ?, ?, ?, ?)
    `,
    [
      title,
      normStr(payload.department),
      normStr(payload.semester),
      normStr(payload.course_code),
      userId,
      payload.is_public === undefined ? 1 : payload.is_public ? 1 : 0,
    ]
  );
  const [[created]] = await db.query("SELECT * FROM reading_lists WHERE id = ?", [res.insertId]);
  return { ...created, items: [] };
}

async function addReadingListItem(listId, payload = {}) {
  const bookId = Number(payload.book_id);
  if (!bookId) {
    throw new AppError("book_id is required", 400, { code: "VALIDATION_ERROR" });
  }
  const [res] = await db.query(
    `
    INSERT INTO reading_list_items (list_id, book_id, notes, sort_order)
    VALUES (?, ?, ?, ?)
    `,
    [
      Number(listId),
      bookId,
      normStr(payload.notes),
      Math.max(1, Number.parseInt(payload.sort_order, 10) || 1),
    ]
  );
  const [[created]] = await db.query("SELECT * FROM reading_list_items WHERE id = ?", [res.insertId]);
  return created;
}

async function removeReadingListItem(listId, itemId) {
  await db.query("DELETE FROM reading_list_items WHERE id = ? AND list_id = ?", [
    Number(itemId),
    Number(listId),
  ]);
  return { removed: true };
}

// ==========================================
// Library Events & RSVP
// ==========================================

async function listEvents() {
  const [events] = await db.query(
    `
    SELECT
      le.*,
      br.name AS branch_name,
      (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = le.id AND er.status IN ('REGISTERED', 'ATTENDED')) AS registered_count,
      (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = le.id AND er.status = 'WAITLISTED') AS waitlist_count
    FROM library_events le
    LEFT JOIN branches br ON br.id = le.branch_id
    ORDER BY le.event_date DESC, le.start_time ASC
    `
  );
  return events;
}

async function createEvent(payload = {}) {
  const title = normStr(payload.title);
  const eventDate = normStr(payload.event_date)?.slice(0, 10);
  const startTime = normStr(payload.start_time)?.slice(0, 5) || "10:00";
  const endTime = normStr(payload.end_time)?.slice(0, 5) || "11:30";
  if (!title || !eventDate) {
    throw new AppError("Event title and event_date are required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const [res] = await db.query(
    `
    INSERT INTO library_events (
      branch_id, title, event_type, speaker, event_date, start_time, end_time, location, capacity, status, description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?)
    `,
    [
      payload.branch_id ? Number(payload.branch_id) : 1,
      title,
      normStr(payload.event_type)?.toUpperCase() || "WORKSHOP",
      normStr(payload.speaker),
      eventDate,
      startTime,
      endTime,
      normStr(payload.location) || "Main Seminar Hall",
      Math.max(1, Number.parseInt(payload.capacity, 10) || 40),
      normStr(payload.description),
    ]
  );
  const [[created]] = await db.query("SELECT * FROM library_events WHERE id = ?", [res.insertId]);
  return created;
}

async function rsvpEvent(eventId, payload = {}) {
  const memberId = Number(payload.member_id);
  if (!memberId) {
    throw new AppError("member_id is required for event RSVP", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  return db.withTransaction(async (conn) => {
    const [[ev]] = await conn.query(
      "SELECT * FROM library_events WHERE id = ? FOR UPDATE",
      [Number(eventId)]
    );
    if (!ev || ev.status !== "SCHEDULED") {
      throw new AppError("Event not found or not open for registration", 404, {
        code: "EVENT_UNAVAILABLE",
      });
    }

    const [[countRow]] = await conn.query(
      `
      SELECT COUNT(*) AS cnt
      FROM event_registrations
      WHERE event_id = ? AND status IN ('REGISTERED', 'ATTENDED')
      `,
      [ev.id]
    );
    const rsvpStatus =
      Number(countRow?.cnt || 0) < Number(ev.capacity || 40)
        ? "REGISTERED"
        : "WAITLISTED";

    await conn.query(
      `
      INSERT INTO event_registrations (event_id, member_id, status)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE status = VALUES(status)
      `,
      [ev.id, memberId, rsvpStatus]
    );

    const [[reg]] = await conn.query(
      "SELECT * FROM event_registrations WHERE event_id = ? AND member_id = ?",
      [ev.id, memberId]
    );
    return reg;
  });
}

async function listEventRegistrations(eventId) {
  const [rows] = await db.query(
    `
    SELECT er.*, m.full_name, m.member_code, m.email
    FROM event_registrations er
    JOIN members m ON m.id = er.member_id
    WHERE er.event_id = ?
    ORDER BY er.id ASC
    `,
    [Number(eventId)]
  );
  return rows;
}

async function markRegistrationAttended(regId) {
  await db.query(
    "UPDATE event_registrations SET status = 'ATTENDED' WHERE id = ?",
    [Number(regId)]
  );
  const [[updated]] = await db.query(
    "SELECT * FROM event_registrations WHERE id = ?",
    [Number(regId)]
  );
  if (!updated) throw new AppError("Registration not found", 404, { code: "NOT_FOUND" });
  return updated;
}

module.exports = {
  signAssetToken,
  verifyAssetToken,
  listBookAssets,
  createBookAsset,
  generateSignedAssetUrl,
  resolveSignedAssetAccess,
  listReadingLists,
  createReadingList,
  addReadingListItem,
  removeReadingListItem,
  listEvents,
  createEvent,
  rsvpEvent,
  listEventRegistrations,
  markRegistrationAttended,
};
