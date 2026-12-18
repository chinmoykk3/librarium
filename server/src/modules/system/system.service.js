const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");
const { safeRecordAudit, encodeIp, decodeIp } = require("../auth/auth.service");
const notificationService = require("../../services/notificationService");

function parseJsonMaybe(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }
  return value;
}

function getPoolMetrics(dbClient) {
  const internalPool = dbClient?.pool?.pool || dbClient?._pool || null;
  const configLimit =
    dbClient?.pool?.config?.connectionLimit ??
    internalPool?.config?.connectionLimit ??
    null;

  if (!internalPool) {
    return {
      totalConnections: null,
      freeConnections: null,
      queuedRequests: null,
      connectionLimit: configLimit,
    };
  }

  return {
    totalConnections: Array.isArray(internalPool._allConnections)
      ? internalPool._allConnections.length
      : null,
    freeConnections: Array.isArray(internalPool._freeConnections)
      ? internalPool._freeConnections.length
      : null,
    queuedRequests: Array.isArray(internalPool._connectionQueue)
      ? internalPool._connectionQueue.length
      : null,
    connectionLimit: configLimit,
  };
}

// ---------- Branches ----------

async function listBranches({ activeOnly } = {}) {
  let sql =
    "SELECT id, code, name, email, phone, address, timezone, is_active, created_at FROM branches";
  const params = [];

  if (activeOnly === true || activeOnly === "true") {
    sql += " WHERE is_active = 1";
  }

  sql += " ORDER BY id ASC";
  const [rows] = await db.query(sql, params);
  return rows || [];
}

async function createBranch(data, actor = {}) {
  const code = data.code.trim().toUpperCase();
  const [existing] = await db.query("SELECT id FROM branches WHERE code = ?", [
    code,
  ]);
  if (existing && existing.length > 0) {
    throw new AppError(`Branch code '${code}' already exists`, 409, {
      code: "DUPLICATE_BRANCH_CODE",
    });
  }

  const isActive = data.is_active !== undefined ? Boolean(data.is_active) : true;
  const timezone = data.timezone || "Asia/Kolkata";

  const [result] = await db.query(
    `INSERT INTO branches (code, name, email, phone, address, timezone, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      code,
      data.name.trim(),
      data.email || null,
      data.phone || null,
      data.address || null,
      timezone,
      isActive ? 1 : 0,
    ]
  );

  const branchId = result?.insertId;
  const [rows] = await db.query(
    "SELECT id, code, name, email, phone, address, timezone, is_active, created_at FROM branches WHERE id = ?",
    [branchId]
  );
  const created = rows && rows[0] ? rows[0] : { id: branchId, code, name: data.name };

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "BRANCH_CREATED",
    entity_type: "branches",
    entity_id: String(branchId || code),
    after_json: created,
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return created;
}

async function updateBranch(id, updates, actor = {}) {
  const [existingRows] = await db.query(
    "SELECT id, code, name, email, phone, address, timezone, is_active, created_at FROM branches WHERE id = ?",
    [id]
  );
  if (!existingRows || existingRows.length === 0) {
    throw new AppError("Branch not found", 404, { code: "BRANCH_NOT_FOUND" });
  }
  const before = existingRows[0];

  const fields = [];
  const params = [];

  if (updates.code !== undefined) {
    const nextCode = updates.code.trim().toUpperCase();
    if (nextCode !== before.code) {
      const [dup] = await db.query(
        "SELECT id FROM branches WHERE code = ? AND id <> ?",
        [nextCode, id]
      );
      if (dup && dup.length > 0) {
        throw new AppError(`Branch code '${nextCode}' already exists`, 409, {
          code: "DUPLICATE_BRANCH_CODE",
        });
      }
    }
    fields.push("code = ?");
    params.push(nextCode);
  }
  if (updates.name !== undefined) {
    fields.push("name = ?");
    params.push(updates.name.trim());
  }
  if (updates.email !== undefined) {
    fields.push("email = ?");
    params.push(updates.email || null);
  }
  if (updates.phone !== undefined) {
    fields.push("phone = ?");
    params.push(updates.phone || null);
  }
  if (updates.address !== undefined) {
    fields.push("address = ?");
    params.push(updates.address || null);
  }
  if (updates.timezone !== undefined) {
    fields.push("timezone = ?");
    params.push(updates.timezone);
  }
  if (updates.is_active !== undefined) {
    fields.push("is_active = ?");
    params.push(updates.is_active ? 1 : 0);
  }

  if (fields.length > 0) {
    params.push(id);
    await db.query(
      `UPDATE branches SET ${fields.join(", ")} WHERE id = ?`,
      params
    );
  }

  const [updatedRows] = await db.query(
    "SELECT id, code, name, email, phone, address, timezone, is_active, created_at FROM branches WHERE id = ?",
    [id]
  );
  const after = updatedRows && updatedRows[0] ? updatedRows[0] : before;

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "BRANCH_UPDATED",
    entity_type: "branches",
    entity_id: String(id),
    before_json: before,
    after_json: after,
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return after;
}

// ---------- Holidays ----------

async function listHolidays({ branch_id, year, from, to } = {}) {
  const conditions = [];
  const params = [];

  if (branch_id !== undefined && branch_id !== null && branch_id !== "") {
    conditions.push("(h.branch_id = ? OR h.branch_id IS NULL)");
    params.push(Number(branch_id));
  }
  if (year) {
    conditions.push("YEAR(h.holiday_date) = ?");
    params.push(Number(year));
  }
  if (from) {
    conditions.push("h.holiday_date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("h.holiday_date <= ?");
    params.push(to);
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const [rows] = await db.query(
    `SELECT h.id, h.branch_id, h.holiday_date, h.name,
            b.code AS branch_code, b.name AS branch_name
     FROM holidays h
     LEFT JOIN branches b ON b.id = h.branch_id
     ${whereSql}
     ORDER BY h.holiday_date ASC, h.id ASC`,
    params
  );

  return rows || [];
}

async function createHoliday(data, actor = {}) {
  const branchId = data.branch_id ?? null;

  if (branchId !== null) {
    const [branchRows] = await db.query(
      "SELECT id FROM branches WHERE id = ?",
      [branchId]
    );
    if (!branchRows || branchRows.length === 0) {
      throw new AppError("Branch not found", 404, { code: "BRANCH_NOT_FOUND" });
    }
  }

  const [dup] = await db.query(
    "SELECT id FROM holidays WHERE holiday_date = ? AND (branch_id <=> ?)",
    [data.holiday_date, branchId]
  );
  if (dup && dup.length > 0) {
    throw new AppError("Holiday already exists for this date and branch", 409, {
      code: "DUPLICATE_HOLIDAY",
    });
  }

  const [result] = await db.query(
    "INSERT INTO holidays (branch_id, holiday_date, name) VALUES (?, ?, ?)",
    [branchId, data.holiday_date, data.name.trim()]
  );

  const holidayId = result?.insertId;
  const [rows] = await db.query(
    `SELECT h.id, h.branch_id, h.holiday_date, h.name,
            b.code AS branch_code, b.name AS branch_name
     FROM holidays h
     LEFT JOIN branches b ON b.id = h.branch_id
     WHERE h.id = ?`,
    [holidayId]
  );
  const created =
    rows && rows[0]
      ? rows[0]
      : {
          id: holidayId,
          branch_id: branchId,
          holiday_date: data.holiday_date,
          name: data.name.trim(),
        };

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "HOLIDAY_CREATED",
    entity_type: "holidays",
    entity_id: String(holidayId || data.holiday_date),
    after_json: created,
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return created;
}

async function deleteHoliday(id, actor = {}) {
  const [rows] = await db.query(
    "SELECT id, branch_id, holiday_date, name FROM holidays WHERE id = ?",
    [id]
  );
  if (!rows || rows.length === 0) {
    throw new AppError("Holiday not found", 404, { code: "HOLIDAY_NOT_FOUND" });
  }
  const before = rows[0];

  await db.query("DELETE FROM holidays WHERE id = ?", [id]);

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "HOLIDAY_DELETED",
    entity_type: "holidays",
    entity_id: String(id),
    before_json: before,
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return { deleted: true, id: Number(id) };
}

// ---------- Audit Logs ----------

async function listAuditLogs({
  page = 1,
  limit = 20,
  entity_type,
  action,
  actor_user_id,
  entity_id,
} = {}) {
  const conditions = [];
  const params = [];

  if (entity_type) {
    conditions.push("a.entity_type = ?");
    params.push(entity_type);
  }
  if (action) {
    conditions.push("a.action = ?");
    params.push(action);
  }
  if (actor_user_id !== undefined && actor_user_id !== null && actor_user_id !== "") {
    conditions.push("a.actor_user_id = ?");
    params.push(Number(actor_user_id));
  }
  if (entity_id) {
    conditions.push("a.entity_id = ?");
    params.push(String(entity_id));
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total FROM audit_logs a ${whereSql}`,
    params
  );
  const total = Number(countRows?.[0]?.total || 0);

  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const [rows] = await db.query(
    `SELECT a.id, a.actor_user_id, a.actor_role, a.action, a.entity_type, a.entity_id,
            a.before_json, a.after_json, a.ip_address, a.request_id, a.created_at,
            u.full_name AS actor_name, u.email AS actor_email
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.actor_user_id
     ${whereSql}
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const items = (rows || []).map((row) => ({
    ...row,
    before_json: parseJsonMaybe(row.before_json),
    after_json: parseJsonMaybe(row.after_json),
    ip_address: decodeIp(row.ip_address),
  }));

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      sort: "created_at:desc",
    },
  };
}

// ---------- Health ----------

function getLiveStatus() {
  return {
    status: "live",
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

async function getReadyStatus(dbClient = db) {
  await dbClient.query("SELECT 1");
  return {
    status: "ready",
    database: "connected",
    pool: getPoolMetrics(dbClient),
  };
}

// ---------- Notifications (v1 scoped wrapper) ----------

async function listNotifications(userId) {
  return notificationService.getNotifications(userId);
}

async function createNotification(payload) {
  return notificationService.addNotification(payload);
}

async function markNotificationRead(id, userId) {
  return notificationService.markRead(id, userId);
}

async function markAllNotificationsRead(userId) {
  return notificationService.markAllRead(userId);
}

async function deleteNotification(id, userId, options) {
  return notificationService.deleteNotification(id, userId, options);
}

async function clearUserNotifications(userId) {
  return notificationService.clearNotifications(userId);
}

// ---------- Announcements ----------

async function listActiveAnnouncements() {
  const [rows] = await db.query(
    `SELECT id, title, message, severity, is_active, starts_at, ends_at, created_by_user_id, created_at
     FROM announcements
     WHERE is_active = 1
       AND (starts_at IS NULL OR starts_at <= NOW())
       AND (ends_at IS NULL OR ends_at >= NOW())
     ORDER BY
       CASE severity WHEN 'CRITICAL' THEN 1 WHEN 'WARNING' THEN 2 ELSE 3 END ASC,
       created_at DESC,
       id DESC`
  );
  return rows || [];
}

async function listAllAnnouncements() {
  const [rows] = await db.query(
    `SELECT a.id, a.title, a.message, a.severity, a.is_active, a.starts_at, a.ends_at,
            a.created_by_user_id, a.created_at, u.full_name AS created_by_name
     FROM announcements a
     LEFT JOIN users u ON u.id = a.created_by_user_id
     ORDER BY a.created_at DESC, a.id DESC`
  );
  return rows || [];
}

async function createAnnouncement(data, actor = {}) {
  const isActive = data.is_active !== undefined ? Boolean(data.is_active) : true;
  const severity = data.severity || "INFO";

  const [result] = await db.query(
    `INSERT INTO announcements (title, message, severity, is_active, starts_at, ends_at, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      data.title.trim(),
      data.message.trim(),
      severity,
      isActive ? 1 : 0,
      data.starts_at || null,
      data.ends_at || null,
      actor.id || null,
    ]
  );

  const id = result?.insertId;
  const [rows] = await db.query(
    `SELECT id, title, message, severity, is_active, starts_at, ends_at, created_by_user_id, created_at
     FROM announcements WHERE id = ?`,
    [id]
  );
  const created =
    rows && rows[0]
      ? rows[0]
      : {
          id,
          title: data.title.trim(),
          message: data.message.trim(),
          severity,
          is_active: isActive ? 1 : 0,
          starts_at: data.starts_at || null,
          ends_at: data.ends_at || null,
          created_by_user_id: actor.id || null,
        };

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "ANNOUNCEMENT_CREATED",
    entity_type: "announcements",
    entity_id: String(id || data.title),
    after_json: created,
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return created;
}

async function updateAnnouncement(id, updates, actor = {}) {
  const [existingRows] = await db.query(
    `SELECT id, title, message, severity, is_active, starts_at, ends_at, created_by_user_id, created_at
     FROM announcements WHERE id = ?`,
    [id]
  );
  if (!existingRows || existingRows.length === 0) {
    throw new AppError("Announcement not found", 404, {
      code: "ANNOUNCEMENT_NOT_FOUND",
    });
  }
  const before = existingRows[0];

  const fields = [];
  const params = [];
  if (updates.title !== undefined) {
    fields.push("title = ?");
    params.push(updates.title.trim());
  }
  if (updates.message !== undefined) {
    fields.push("message = ?");
    params.push(updates.message.trim());
  }
  if (updates.severity !== undefined) {
    fields.push("severity = ?");
    params.push(updates.severity);
  }
  if (updates.is_active !== undefined) {
    fields.push("is_active = ?");
    params.push(updates.is_active ? 1 : 0);
  }
  if (updates.starts_at !== undefined) {
    fields.push("starts_at = ?");
    params.push(updates.starts_at || null);
  }
  if (updates.ends_at !== undefined) {
    fields.push("ends_at = ?");
    params.push(updates.ends_at || null);
  }

  if (fields.length > 0) {
    params.push(id);
    await db.query(
      `UPDATE announcements SET ${fields.join(", ")} WHERE id = ?`,
      params
    );
  }

  const [updatedRows] = await db.query(
    `SELECT id, title, message, severity, is_active, starts_at, ends_at, created_by_user_id, created_at
     FROM announcements WHERE id = ?`,
    [id]
  );
  const after = updatedRows && updatedRows[0] ? updatedRows[0] : before;

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "ANNOUNCEMENT_UPDATED",
    entity_type: "announcements",
    entity_id: String(id),
    before_json: before,
    after_json: after,
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return after;
}

async function deleteAnnouncement(id, actor = {}) {
  const [rows] = await db.query(
    "SELECT id, title, message, severity, is_active FROM announcements WHERE id = ?",
    [id]
  );
  if (!rows || rows.length === 0) {
    throw new AppError("Announcement not found", 404, {
      code: "ANNOUNCEMENT_NOT_FOUND",
    });
  }
  const before = rows[0];

  await db.query("DELETE FROM announcements WHERE id = ?", [id]);

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "ANNOUNCEMENT_DELETED",
    entity_type: "announcements",
    entity_id: String(id),
    before_json: before,
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return { deleted: true, id: Number(id) };
}

module.exports = {
  listBranches,
  createBranch,
  updateBranch,
  listHolidays,
  createHoliday,
  deleteHoliday,
  listAuditLogs,
  getLiveStatus,
  getReadyStatus,
  listNotifications,
  createNotification,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  clearUserNotifications,
  listActiveAnnouncements,
  listAllAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
};
