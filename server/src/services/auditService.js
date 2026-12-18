const db = require("../config/db");

function serializeJsonField(value) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  return JSON.stringify(value);
}

/**
 * Append an immutable audit event to `audit_logs`.
 * Gracefully no-ops if `audit_logs` table does not exist yet (e.g. partial DB or mocked test).
 *
 * @param {object} entry
 * @param {number|null} [entry.actorUserId]
 * @param {string|null} [entry.actorRole]
 * @param {string} entry.action
 * @param {string} entry.entityType
 * @param {string|number} entry.entityId
 * @param {unknown} [entry.before]
 * @param {unknown} [entry.after]
 * @param {string|null} [entry.ipAddress]
 * @param {string|null} [entry.requestId]
 * @param {import("mysql2/promise").Connection|import("mysql2/promise").Pool} [conn]
 * @returns {Promise<{ insertId: number|null }|null>}
 */
async function recordAudit(entry = {}, conn = null) {
  const executor = conn || db;
  if (!executor || typeof executor.query !== "function") {
    return null;
  }

  const actorUserId = entry.actorUserId ?? entry.actor_user_id ?? null;
  const rawRole = entry.actorRole ?? entry.actor_role ?? null;
  const actorRole = rawRole ? String(rawRole).slice(0, 40) : null;
  const action = String(entry.action || "UNKNOWN_ACTION").slice(0, 80);
  const entityType = String(entry.entityType ?? entry.entity_type ?? "system").slice(0, 50);
  const entityId = String(entry.entityId ?? entry.entity_id ?? "").slice(0, 64);
  const beforeJson = serializeJsonField(
    entry.before !== undefined
      ? entry.before
      : entry.beforeJson !== undefined
        ? entry.beforeJson
        : entry.before_json,
  );
  const afterJson = serializeJsonField(
    entry.after !== undefined
      ? entry.after
      : entry.afterJson !== undefined
        ? entry.afterJson
        : entry.after_json,
  );
  const rawIp = entry.ipAddress ?? entry.ip_address ?? null;
  const ipAddress = rawIp ? String(rawIp).slice(0, 45) : null;
  const rawRequestId = entry.requestId ?? entry.request_id ?? null;
  const requestId = rawRequestId ? String(rawRequestId).slice(0, 64) : null;

  try {
    const [result] = await executor.query(
      `INSERT INTO audit_logs
       (
         actor_user_id,
         actor_role,
         action,
         entity_type,
         entity_id,
         before_json,
         after_json,
         ip_address,
         request_id
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actorUserId,
        actorRole,
        action,
        entityType,
        entityId,
        beforeJson,
        afterJson,
        ipAddress,
        requestId,
      ],
    );

    return { insertId: result?.insertId ?? null };
  } catch (err) {
    if (err?.code === "ER_NO_SUCH_TABLE" || err?.errno === 1146) {
      return null;
    }
    throw err;
  }
}

module.exports = {
  recordAudit,
};
