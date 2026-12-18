const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../../config/db");
const logger = require("../../config/logger");
const { AppError } = require("../../middleware/errorHandler");
const { getPermissionsForRole } = require("../../middleware/authorize");

const BCRYPT_ROUNDS = 12;
const REFRESH_COOKIE_NAME = "librarium_rt";
const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MINUTES = 15;

function loadAuditService() {
  let resolved;
  try {
    resolved = require.resolve("../../services/auditService");
  } catch (err) {
    if (err && err.code === "MODULE_NOT_FOUND") {
      return { recordAudit: async () => {} };
    }
    throw err;
  }
  return require(resolved);
}

const auditService = loadAuditService();

function generateUlid(nowMs = Date.now()) {
  let time = nowMs;
  const timeChars = new Array(10);
  for (let i = 9; i >= 0; i -= 1) {
    timeChars[i] = CROCKFORD_BASE32[time % 32];
    time = Math.floor(time / 32);
  }
  const randomBytes = crypto.randomBytes(16);
  let randStr = "";
  for (let i = 0; i < 16; i += 1) {
    randStr += CROCKFORD_BASE32[randomBytes[i] & 31];
  }
  return timeChars.join("") + randStr;
}

function hashToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return cookies;
  }
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = value;
      }
    }
  }
  return cookies;
}

function extractClientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  const raw =
    typeof forwarded === "string" && forwarded.trim()
      ? forwarded.split(",")[0].trim()
      : req.ip || req.socket?.remoteAddress || null;
  if (!raw) return null;
  return raw.startsWith("::ffff:") ? raw.slice(7) : raw;
}

function encodeIp(ipString) {
  if (!ipString || typeof ipString !== "string") return null;
  const clean = ipString.startsWith("::ffff:") ? ipString.slice(7) : ipString.trim();
  if (!clean) return null;
  return clean.slice(0, 45);
}

function decodeIp(val) {
  if (!val) return null;
  if (typeof val === "string") return val;
  if (Buffer.isBuffer(val)) {
    if (val.length === 4) {
      return `${val[0]}.${val[1]}.${val[2]}.${val[3]}`;
    }
    if (val.length === 16) {
      const groups = [];
      for (let i = 0; i < 16; i += 2) {
        groups.push(val.readUInt16BE(i).toString(16));
      }
      return groups.join(":");
    }
    return val.toString("utf8");
  }
  return null;
}

function getAccessSecret() {
  const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError("Server authentication configuration error.", 500, {
      code: "AUTH_CONFIG_ERROR",
    });
  }
  return secret;
}

function getAccessExpiresIn() {
  return process.env.JWT_ACCESS_EXPIRES_IN || "15m";
}

function getRefreshTtlMs() {
  const days = Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7;
  return days * 24 * 60 * 60 * 1000;
}

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: getRefreshTtlMs(),
  };
}

function getClearCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

function signAccessToken(user, familyId) {
  return jwt.sign(
    {
      id: user.id,
      public_id: user.public_id || null,
      role: user.role,
      family_id: familyId || null,
    },
    getAccessSecret(),
    { expiresIn: getAccessExpiresIn() }
  );
}

function sanitizeUser(user) {
  return {
    id: user.id,
    public_id: user.public_id || null,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    permissions: getPermissionsForRole(user.role),
  };
}

async function safeRecordAudit(entry, conn) {
  if (!auditService || typeof auditService.recordAudit !== "function") return;
  try {
    await auditService.recordAudit(entry, conn);
  } catch (err) {
    // Gracefully ignore missing audit_logs table in unit tests or unmigrated DBs
    if (
      err &&
      (err.code === "ER_NO_SUCH_TABLE" ||
        err.code === "ER_BAD_FIELD_ERROR" ||
        (typeof err.message === "string" && err.message.includes("audit_logs")))
    ) {
      return;
    }
    logger.warn({ err, action: entry?.action }, "Audit log write skipped");
  }
}

async function safeUpdateLoginFailure(user) {
  try {
    const nextFailed = Number(user.failed_logins || 0) + 1;
    if (nextFailed >= MAX_FAILED_LOGINS) {
      await db.query(
        `UPDATE users
         SET failed_logins = ?,
             locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE)
         WHERE id = ?`,
        [nextFailed, LOCK_DURATION_MINUTES, user.id]
      );
    } else {
      await db.query("UPDATE users SET failed_logins = ? WHERE id = ?", [
        nextFailed,
        user.id,
      ]);
    }
  } catch (err) {
    if (err && (err.code === "ER_BAD_FIELD_ERROR" || err.code === "ER_NO_SUCH_TABLE")) {
      return;
    }
    logger.warn({ err }, "Failed to update failed_logins counter");
  }
}

async function safeResetLoginCounters(userId) {
  try {
    await db.query(
      "UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?",
      [userId]
    );
  } catch (err) {
    if (err && (err.code === "ER_BAD_FIELD_ERROR" || err.code === "ER_NO_SUCH_TABLE")) {
      return;
    }
    logger.warn({ err }, "Failed to reset login counters");
  }
}

async function createRefreshTokenSession({ userId, familyId, userAgent, ip, conn }) {
  const executor = conn || db;
  const rawToken = crypto.randomBytes(48).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const resolvedFamilyId = familyId || generateUlid();
  const expiresAt = new Date(Date.now() + getRefreshTtlMs());
  const ipBuffer = encodeIp(ip);
  const ua = userAgent ? String(userAgent).slice(0, 255) : null;

  await executor.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, tokenHash, resolvedFamilyId, ua, ipBuffer, expiresAt]
  );

  return {
    rawToken,
    tokenHash,
    familyId: resolvedFamilyId,
    expiresAt,
  };
}

async function login({ email, password, userAgent, ip, requestId }) {
  const [rows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);

  if (!rows || rows.length === 0) {
    throw new AppError("Invalid email or password", 401, {
      code: "INVALID_CREDENTIALS",
    });
  }

  const user = rows[0];

  if (user.status === "DISABLED") {
    throw new AppError("Account is disabled", 403, {
      code: "ACCOUNT_DISABLED",
    });
  }

  if (
    user.status === "LOCKED" ||
    (user.locked_until && new Date(user.locked_until) > new Date())
  ) {
    throw new AppError("Account is temporarily locked. Try again later.", 423, {
      code: "ACCOUNT_LOCKED",
    });
  }

  const storedHash = user.password || user.password_hash;
  if (typeof storedHash !== "string" || !storedHash.startsWith("$2")) {
    throw new AppError("Invalid email or password", 401, {
      code: "INVALID_CREDENTIALS",
    });
  }

  const valid = await bcrypt.compare(password, storedHash);
  if (!valid) {
    await safeUpdateLoginFailure(user);
    throw new AppError("Invalid email or password", 401, {
      code: "INVALID_CREDENTIALS",
    });
  }

  await safeResetLoginCounters(user.id);

  const session = await createRefreshTokenSession({
    userId: user.id,
    userAgent,
    ip,
  });

  const accessToken = signAccessToken(user, session.familyId);

  await safeRecordAudit({
    actor_user_id: user.id,
    actor_role: user.role,
    action: "USER_LOGIN",
    entity_type: "users",
    entity_id: String(user.id),
    after_json: { email: user.email, family_id: session.familyId },
    ip_address: encodeIp(ip),
    request_id: requestId || null,
  });

  return {
    accessToken,
    token: accessToken,
    expiresIn: getAccessExpiresIn(),
    refreshToken: session.rawToken,
    familyId: session.familyId,
    user: sanitizeUser(user),
  };
}

async function register({ full_name, email, password, phone, ip, requestId }) {
  const [exists] = await db.query("SELECT id FROM users WHERE email = ?", [email]);

  if (exists && exists.length > 0) {
    throw new AppError("Email already exists", 409, {
      code: "EMAIL_EXISTS",
    });
  }

  const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const publicId = generateUlid();
  const lockedRole = "Student";

  let result;
  try {
    [result] = await db.query(
      `INSERT INTO users (public_id, full_name, email, password, phone, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [publicId, full_name, email, hashed, phone || null, lockedRole]
    );
  } catch (err) {
    if (err && err.code === "ER_BAD_FIELD_ERROR") {
      [result] = await db.query(
        `INSERT INTO users (full_name, email, password, phone, role)
         VALUES (?, ?, ?, ?, ?)`,
        [full_name, email, hashed, phone || null, lockedRole]
      );
    } else {
      throw err;
    }
  }

  const userId = result?.insertId || null;

  await safeRecordAudit({
    actor_user_id: userId,
    actor_role: lockedRole,
    action: "USER_REGISTERED",
    entity_type: "users",
    entity_id: String(userId || email),
    after_json: { full_name, email, role: lockedRole },
    ip_address: encodeIp(ip),
    request_id: requestId || null,
  });

  return {
    id: userId,
    public_id: publicId,
    full_name,
    email,
    role: lockedRole,
  };
}

async function refresh({ rawRefreshToken, userAgent, ip, requestId }) {
  if (!rawRefreshToken) {
    throw new AppError("Refresh token required", 401, {
      code: "MISSING_REFRESH_TOKEN",
    });
  }

  const tokenHash = hashToken(rawRefreshToken);

  const txResult = await db.withTransaction(async (conn) => {
    const [tokenRows] = await conn.query(
      "SELECT * FROM refresh_tokens WHERE token_hash = ? FOR UPDATE",
      [tokenHash]
    );

    if (!tokenRows || tokenRows.length === 0) {
      return { outcome: "invalid" };
    }

    const tokenRow = tokenRows[0];

    // Replay detection: a previously rotated/revoked token was reused -> revoke entire family
    if (tokenRow.revoked_at !== null && tokenRow.revoked_at !== undefined) {
      await conn.query(
        "UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE family_id = ?",
        [tokenRow.family_id]
      );
      return {
        outcome: "reused",
        familyId: tokenRow.family_id,
        userId: tokenRow.user_id,
      };
    }

    if (new Date(tokenRow.expires_at) <= new Date()) {
      await conn.query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?", [
        tokenRow.id,
      ]);
      return {
        outcome: "expired",
        familyId: tokenRow.family_id,
        userId: tokenRow.user_id,
      };
    }

    const [userRows] = await conn.query("SELECT * FROM users WHERE id = ?", [
      tokenRow.user_id,
    ]);

    if (!userRows || userRows.length === 0) {
      await conn.query(
        "UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE family_id = ?",
        [tokenRow.family_id]
      );
      return { outcome: "account_unavailable", familyId: tokenRow.family_id };
    }

    const user = userRows[0];
    if (user.status === "DISABLED" || user.status === "LOCKED") {
      await conn.query(
        "UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE family_id = ?",
        [tokenRow.family_id]
      );
      return { outcome: "account_unavailable", familyId: tokenRow.family_id };
    }

    // Rotate current token and issue replacement in the same family
    await conn.query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?", [
      tokenRow.id,
    ]);

    const nextSession = await createRefreshTokenSession({
      userId: user.id,
      familyId: tokenRow.family_id,
      userAgent,
      ip,
      conn,
    });

    return {
      outcome: "ok",
      user,
      newRawToken: nextSession.rawToken,
      familyId: tokenRow.family_id,
    };
  });

  if (txResult.outcome === "invalid") {
    throw new AppError("Invalid refresh token", 401, {
      code: "INVALID_REFRESH_TOKEN",
    });
  }

  if (txResult.outcome === "reused") {
    await safeRecordAudit({
      actor_user_id: txResult.userId,
      actor_role: null,
      action: "REFRESH_TOKEN_REPLAY_DETECTED",
      entity_type: "refresh_tokens",
      entity_id: String(txResult.familyId),
      after_json: { family_id: txResult.familyId },
      ip_address: encodeIp(ip),
      request_id: requestId || null,
    });

    throw new AppError(
      "Refresh token reuse detected. Session family revoked.",
      401,
      {
        code: "REFRESH_TOKEN_REUSED",
        details: [{ clearCookie: true }],
      }
    );
  }

  if (txResult.outcome === "expired") {
    throw new AppError("Refresh token expired", 401, {
      code: "REFRESH_TOKEN_EXPIRED",
      details: [{ clearCookie: true }],
    });
  }

  if (txResult.outcome === "account_unavailable") {
    throw new AppError("Account is locked or disabled", 401, {
      code: "ACCOUNT_UNAVAILABLE",
      details: [{ clearCookie: true }],
    });
  }

  const accessToken = signAccessToken(txResult.user, txResult.familyId);

  return {
    accessToken,
    token: accessToken,
    expiresIn: getAccessExpiresIn(),
    refreshToken: txResult.newRawToken,
    familyId: txResult.familyId,
    user: sanitizeUser(txResult.user),
  };
}

async function logout({ userId, userRole, familyIdFromJwt, rawRefreshToken, ip, requestId }) {
  let targetFamilyId = familyIdFromJwt || null;

  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    const [rows] = await db.query(
      "SELECT family_id FROM refresh_tokens WHERE token_hash = ? AND user_id = ?",
      [tokenHash, userId]
    );
    if (rows && rows.length > 0) {
      targetFamilyId = rows[0].family_id;
    }
  }

  if (targetFamilyId) {
    await db.query(
      "UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND family_id = ? AND revoked_at IS NULL",
      [userId, targetFamilyId]
    );
  }

  await safeRecordAudit({
    actor_user_id: userId,
    actor_role: userRole,
    action: "USER_LOGOUT",
    entity_type: "users",
    entity_id: String(userId),
    after_json: { family_id: targetFamilyId },
    ip_address: encodeIp(ip),
    request_id: requestId || null,
  });

  return { loggedOut: true };
}

async function logoutAll({ userId, userRole, ip, requestId }) {
  const [result] = await db.query(
    "UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL",
    [userId]
  );

  await safeRecordAudit({
    actor_user_id: userId,
    actor_role: userRole,
    action: "USER_LOGOUT",
    entity_type: "users",
    entity_id: String(userId),
    after_json: { scope: "all", revokedCount: result?.affectedRows || 0 },
    ip_address: encodeIp(ip),
    request_id: requestId || null,
  });

  return {
    loggedOutAll: true,
    revokedCount: result?.affectedRows || 0,
  };
}

async function listSessions({ userId, currentFamilyId }) {
  const [rows] = await db.query(
    `SELECT id, family_id, user_agent, ip_address, expires_at, created_at
     FROM refresh_tokens
     WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()
     ORDER BY created_at DESC`,
    [userId]
  );

  return (rows || []).map((row) => ({
    id: row.id,
    family_id: row.family_id,
    user_agent: row.user_agent || null,
    ip_address: decodeIp(row.ip_address),
    is_current: Boolean(currentFamilyId && row.family_id === currentFamilyId),
    expires_at: row.expires_at,
    created_at: row.created_at,
  }));
}

async function revokeSession({ userId, userRole, sessionId, ip, requestId }) {
  const [rows] = await db.query(
    "SELECT id, family_id FROM refresh_tokens WHERE id = ? AND user_id = ?",
    [sessionId, userId]
  );

  if (!rows || rows.length === 0) {
    throw new AppError("Session not found", 404, {
      code: "SESSION_NOT_FOUND",
    });
  }

  const session = rows[0];
  await db.query(
    "UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE family_id = ? AND user_id = ?",
    [session.family_id, userId]
  );

  await safeRecordAudit({
    actor_user_id: userId,
    actor_role: userRole,
    action: "SESSION_REVOKED",
    entity_type: "refresh_tokens",
    entity_id: String(sessionId),
    after_json: { family_id: session.family_id },
    ip_address: encodeIp(ip),
    request_id: requestId || null,
  });

  return {
    revoked: true,
    sessionId: Number(sessionId),
  };
}

// ---------- Admin Staff & User Management ----------

const ALLOWED_USER_ROLES = [
  "SUPER_ADMIN",
  "Admin",
  "LIBRARIAN",
  "ASSISTANT",
  "FACULTY",
  "STUDENT",
  "Student",
  "PUBLIC",
];

function normalizeStoredRole(role) {
  const trimmed = String(role || "").trim();
  const match = ALLOWED_USER_ROLES.find(
    (r) => r.toLowerCase() === trimmed.toLowerCase()
  );
  if (!match) {
    throw new AppError(`Invalid role: ${trimmed}`, 400, {
      code: "INVALID_ROLE",
    });
  }
  return match;
}

function mapToRbacRoleCode(role) {
  const upper = String(role || "").trim().toUpperCase();
  if (upper === "ADMIN") return "SUPER_ADMIN";
  return upper;
}

async function safeSyncUserRole(userId, role) {
  const roleCode = mapToRbacRoleCode(role);
  try {
    const [roleRows] = await db.query(
      "SELECT id FROM roles WHERE code = ? LIMIT 1",
      [roleCode]
    );
    if (!roleRows || roleRows.length === 0) return;
    const roleId = roleRows[0].id;
    await db.query("DELETE FROM user_roles WHERE user_id = ?", [userId]);
    await db.query(
      "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
      [userId, roleId]
    );
  } catch (err) {
    if (
      err &&
      (err.code === "ER_NO_SUCH_TABLE" || err.code === "ER_BAD_FIELD_ERROR")
    ) {
      return;
    }
    logger.warn({ err, userId, roleCode }, "user_roles sync skipped");
  }
}

function formatAdminUser(row) {
  return {
    id: row.id,
    public_id: row.public_id || null,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone || null,
    role: row.role,
    status: row.status || "ACTIVE",
    last_login_at: row.last_login_at || null,
    created_at: row.created_at || null,
    permissions: getPermissionsForRole(row.role),
  };
}

async function listUsers({ page = 1, limit = 50, role, q } = {}) {
  const conditions = [];
  const params = [];

  if (role) {
    conditions.push("UPPER(role) = UPPER(?)");
    params.push(role.trim());
  }
  if (q && q.trim()) {
    const escaped = q.trim().replace(/[%_]/g, "\\$&");
    const like = `%${escaped}%`;
    conditions.push("(full_name LIKE ? OR email LIKE ?)");
    params.push(like, like);
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  let total = 0;
  try {
    const [countRows] = await db.query(
      `SELECT COUNT(*) AS total FROM users ${whereSql}`,
      params
    );
    total = Number(countRows?.[0]?.total || 0);
  } catch (err) {
    if (!err || err.code !== "ER_BAD_FIELD_ERROR") throw err;
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  let rows;
  try {
    [rows] = await db.query(
      `SELECT id, public_id, full_name, email, phone, role, status, last_login_at, created_at
       FROM users
       ${whereSql}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [...params, safeLimit, offset]
    );
  } catch (err) {
    if (err && err.code === "ER_BAD_FIELD_ERROR") {
      [rows] = await db.query(
        `SELECT id, full_name, email, phone, role
         FROM users
         ${whereSql}
         ORDER BY id DESC
         LIMIT ? OFFSET ?`,
        [...params, safeLimit, offset]
      );
    } else {
      throw err;
    }
  }

  const items = (rows || []).map(formatAdminUser);
  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: total || items.length,
      sort: "id:desc",
    },
  };
}

async function createStaffUser(
  { full_name, email, password, phone, role, status = "ACTIVE" },
  actor = {}
) {
  const normalizedRole = normalizeStoredRole(role);
  const [exists] = await db.query("SELECT id FROM users WHERE email = ?", [
    email,
  ]);
  if (exists && exists.length > 0) {
    throw new AppError("Email already exists", 409, {
      code: "EMAIL_EXISTS",
    });
  }

  const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const publicId = generateUlid();

  let result;
  try {
    [result] = await db.query(
      `INSERT INTO users (public_id, full_name, email, password, phone, role, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        publicId,
        full_name.trim(),
        email.trim().toLowerCase(),
        hashed,
        phone || null,
        normalizedRole,
        status,
      ]
    );
  } catch (err) {
    if (err && err.code === "ER_BAD_FIELD_ERROR") {
      [result] = await db.query(
        `INSERT INTO users (full_name, email, password, phone, role)
         VALUES (?, ?, ?, ?, ?)`,
        [
          full_name.trim(),
          email.trim().toLowerCase(),
          hashed,
          phone || null,
          normalizedRole,
        ]
      );
    } else {
      throw err;
    }
  }

  const userId = result?.insertId || null;
  if (userId) {
    await safeSyncUserRole(userId, normalizedRole);
  }

  const created = formatAdminUser({
    id: userId,
    public_id: publicId,
    full_name: full_name.trim(),
    email: email.trim().toLowerCase(),
    phone: phone || null,
    role: normalizedRole,
    status,
  });

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "USER_CREATED",
    entity_type: "users",
    entity_id: String(userId || email),
    after_json: {
      email: created.email,
      full_name: created.full_name,
      role: created.role,
      status: created.status,
    },
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return created;
}

async function updateUserRole(userId, role, actor = {}) {
  const normalizedRole = normalizeStoredRole(role);

  let rows;
  try {
    [rows] = await db.query(
      "SELECT id, public_id, full_name, email, phone, role, status, last_login_at, created_at FROM users WHERE id = ?",
      [userId]
    );
  } catch (err) {
    if (err && err.code === "ER_BAD_FIELD_ERROR") {
      [rows] = await db.query(
        "SELECT id, full_name, email, phone, role FROM users WHERE id = ?",
        [userId]
      );
    } else {
      throw err;
    }
  }

  if (!rows || rows.length === 0) {
    throw new AppError("User not found", 404, { code: "USER_NOT_FOUND" });
  }

  const before = rows[0];
  await db.query("UPDATE users SET role = ? WHERE id = ?", [
    normalizedRole,
    userId,
  ]);
  await safeSyncUserRole(userId, normalizedRole);

  const after = formatAdminUser({ ...before, role: normalizedRole });

  await safeRecordAudit({
    actor_user_id: actor.id || null,
    actor_role: actor.role || null,
    action: "USER_ROLE_UPDATED",
    entity_type: "users",
    entity_id: String(userId),
    before_json: { role: before.role },
    after_json: { role: normalizedRole },
    ip_address: encodeIp(actor.ip),
    request_id: actor.requestId || null,
  });

  return after;
}

module.exports = {
  REFRESH_COOKIE_NAME,
  ALLOWED_USER_ROLES,
  generateUlid,
  hashToken,
  parseCookies,
  extractClientIp,
  encodeIp,
  decodeIp,
  getRefreshCookieOptions,
  getClearCookieOptions,
  createRefreshTokenSession,
  safeRecordAudit,
  login,
  register,
  refresh,
  logout,
  logoutAll,
  listSessions,
  revokeSession,
  listUsers,
  createStaffUser,
  updateUserRole,
};
