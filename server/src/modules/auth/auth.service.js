const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../../config/db");
const logger = require("../../config/logger");
const { AppError } = require("../../middleware/errorHandler");
const { getPermissionsForRole } = require("../../middleware/authorize");
const totp = require("../../utils/totp");

const BCRYPT_ROUNDS = 12;
const REFRESH_COOKIE_NAME = "librarium_rt";
const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MINUTES = 15;
const MFA_BACKUP_CODE_COUNT = 8;
const SSO_STATE_TTL_MS = 10 * 60 * 1000;
const SAFE_SSO_PROVISION_ROLES = new Map([
  ["student", "Student"],
  ["faculty", "FACULTY"],
  ["public", "PUBLIC"],
]);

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

async function login({ email, password, totp_code, mfa_code, userAgent, ip, requestId }) {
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

  let mfaRow = null;
  try {
    const [mfaRows] = await db.query(
      "SELECT * FROM user_mfa_secrets WHERE user_id = ? LIMIT 1",
      [user.id]
    );
    mfaRow = mfaRows && mfaRows.length > 0 ? mfaRows[0] : null;
  } catch (err) {
    if (
      !err ||
      (err.code !== "ER_NO_SUCH_TABLE" && err.code !== "ER_BAD_FIELD_ERROR")
    ) {
      throw err;
    }
  }

  if (mfaRow && Number(mfaRow.is_enabled) === 1) {
    const providedCode =
      typeof totp_code === "string" && totp_code.trim()
        ? totp_code.trim()
        : typeof mfa_code === "string" && mfa_code.trim()
        ? mfa_code.trim()
        : "";

    if (!providedCode) {
      throw new AppError("MFA verification code required", 401, {
        code: "MFA_REQUIRED",
      });
    }

    const totpValid = totp.verifyTotpToken(mfaRow.secret_base32, providedCode);
    let backupResult = null;
    if (!totpValid) {
      backupResult = consumeBackupCode(mfaRow.backup_codes_json, providedCode);
    }

    if (!totpValid && !backupResult?.matched) {
      throw new AppError("Invalid MFA verification code", 401, {
        code: "INVALID_MFA_CODE",
      });
    }

    if (backupResult?.matched) {
      await db.query(
        "UPDATE user_mfa_secrets SET backup_codes_json = ? WHERE user_id = ?",
        [JSON.stringify(backupResult.remaining), user.id]
      );
    }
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

// ---------- Multi-Factor Authentication (TOTP MFA) ----------

function normalizeBackupCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "");
}

function generateBackupCodes(count = MFA_BACKUP_CODE_COUNT) {
  const plaintextCodes = [];
  const hashedCodes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(4).toString("hex").toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plaintextCodes.push(formatted);
    hashedCodes.push(hashToken(normalizeBackupCode(formatted)));
  }
  return { plaintextCodes, hashedCodes };
}

function parseBackupCodesJson(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function safeTimingEqualStrings(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function consumeBackupCode(backupCodesJson, providedCode) {
  const normalized = normalizeBackupCode(providedCode);
  const existing = parseBackupCodesJson(backupCodesJson);
  if (!normalized || existing.length === 0) {
    return { matched: false, remaining: existing };
  }

  const candidateHash = hashToken(normalized);
  let matched = false;
  const remaining = [];

  for (const entry of existing) {
    const entryStr = String(entry || "");
    const matchesEntry =
      safeTimingEqualStrings(entryStr, candidateHash) ||
      safeTimingEqualStrings(normalizeBackupCode(entryStr), normalized);

    if (!matched && matchesEntry) {
      matched = true;
      continue;
    }
    remaining.push(entry);
  }

  return { matched, remaining };
}

async function getMfaStatus(userId) {
  const [rows] = await db.query(
    "SELECT is_enabled, verified_at FROM user_mfa_secrets WHERE user_id = ? LIMIT 1",
    [userId]
  );

  if (!rows || rows.length === 0) {
    return { enabled: false, verified_at: null };
  }

  return {
    enabled: Boolean(Number(rows[0].is_enabled) === 1),
    verified_at: rows[0].verified_at || null,
  };
}

async function setupMfa({ userId, userRole, ip, requestId } = {}) {
  const [userRows] = await db.query(
    "SELECT id, email, full_name FROM users WHERE id = ? LIMIT 1",
    [userId]
  );
  const accountName =
    userRows && userRows[0]?.email
      ? userRows[0].email
      : `user-${userId}@librarium.local`;

  const secret = totp.generateBase32Secret(20);
  const { plaintextCodes, hashedCodes } = generateBackupCodes();
  const issuer = process.env.MFA_ISSUER || "Librarium";
  const otpauthUri = totp.buildOtpAuthUri({
    secret,
    accountName,
    issuer,
  });

  await db.query(
    `INSERT INTO user_mfa_secrets (user_id, secret_base32, is_enabled, backup_codes_json, verified_at)
     VALUES (?, ?, 0, ?, NULL)
     ON DUPLICATE KEY UPDATE
       secret_base32 = VALUES(secret_base32),
       is_enabled = 0,
       backup_codes_json = VALUES(backup_codes_json),
       verified_at = NULL`,
    [userId, secret, JSON.stringify(hashedCodes)]
  );

  await safeRecordAudit({
    actor_user_id: userId,
    actor_role: userRole || null,
    action: "MFA_SETUP_INITIATED",
    entity_type: "user_mfa_secrets",
    entity_id: String(userId),
    ip_address: encodeIp(ip),
    request_id: requestId || null,
  });

  return {
    secret,
    otpauth_uri: otpauthUri,
    backup_codes: plaintextCodes,
  };
}

async function verifyMfa({ userId, userRole, code, ip, requestId } = {}) {
  const [rows] = await db.query(
    "SELECT * FROM user_mfa_secrets WHERE user_id = ? LIMIT 1",
    [userId]
  );

  if (!rows || rows.length === 0) {
    throw new AppError(
      "MFA setup not found. Initialize MFA setup first.",
      400,
      { code: "MFA_NOT_CONFIGURED" }
    );
  }

  const mfaRow = rows[0];
  if (!totp.verifyTotpToken(mfaRow.secret_base32, code)) {
    throw new AppError("Invalid MFA verification code", 400, {
      code: "INVALID_MFA_CODE",
    });
  }

  await db.query(
    "UPDATE user_mfa_secrets SET is_enabled = 1, verified_at = NOW() WHERE user_id = ?",
    [userId]
  );

  const [updatedRows] = await db.query(
    "SELECT verified_at FROM user_mfa_secrets WHERE user_id = ? LIMIT 1",
    [userId]
  );
  const verifiedAt = updatedRows?.[0]?.verified_at || new Date();

  await safeRecordAudit({
    actor_user_id: userId,
    actor_role: userRole || null,
    action: "MFA_ENABLED",
    entity_type: "user_mfa_secrets",
    entity_id: String(userId),
    ip_address: encodeIp(ip),
    request_id: requestId || null,
  });

  return {
    enabled: true,
    verified_at: verifiedAt,
  };
}

async function disableMfa({ userId, userRole, code, ip, requestId } = {}) {
  const [rows] = await db.query(
    "SELECT * FROM user_mfa_secrets WHERE user_id = ? LIMIT 1",
    [userId]
  );

  if (!rows || rows.length === 0 || Number(rows[0].is_enabled) !== 1) {
    throw new AppError("MFA is not enabled for this account", 400, {
      code: "MFA_NOT_ENABLED",
    });
  }

  const mfaRow = rows[0];
  const totpValid = totp.verifyTotpToken(mfaRow.secret_base32, code);
  let backupResult = null;
  if (!totpValid) {
    backupResult = consumeBackupCode(mfaRow.backup_codes_json, code);
  }

  if (!totpValid && !backupResult?.matched) {
    throw new AppError("Invalid MFA verification code", 400, {
      code: "INVALID_MFA_CODE",
    });
  }

  if (backupResult?.matched) {
    await db.query(
      "UPDATE user_mfa_secrets SET is_enabled = 0, backup_codes_json = ? WHERE user_id = ?",
      [JSON.stringify(backupResult.remaining), userId]
    );
  } else {
    await db.query(
      "UPDATE user_mfa_secrets SET is_enabled = 0 WHERE user_id = ?",
      [userId]
    );
  }

  await safeRecordAudit({
    actor_user_id: userId,
    actor_role: userRole || null,
    action: "MFA_DISABLED",
    entity_type: "user_mfa_secrets",
    entity_id: String(userId),
    ip_address: encodeIp(ip),
    request_id: requestId || null,
  });

  return { enabled: false };
}

// ---------- OIDC / SSO Authentication ----------

function getSsoStateSecret() {
  return process.env.SSO_STATE_SECRET || getAccessSecret();
}

function signSsoState(providerCode) {
  const payload = {
    code: String(providerCode).toUpperCase(),
    nonce: crypto.randomBytes(16).toString("hex"),
    iat: Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSsoStateSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySsoState(stateToken, expectedCode) {
  if (typeof stateToken !== "string" || !stateToken.includes(".")) {
    throw new AppError("Invalid SSO state token", 401, {
      code: "INVALID_SSO_STATE",
    });
  }
  const parts = stateToken.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new AppError("Invalid SSO state token", 401, {
      code: "INVALID_SSO_STATE",
    });
  }

  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSsoStateSecret())
    .update(encoded)
    .digest("base64url");

  if (!safeTimingEqualStrings(providedSig, expectedSig)) {
    throw new AppError("Invalid SSO state signature", 401, {
      code: "INVALID_SSO_STATE",
    });
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    throw new AppError("Malformed SSO state payload", 401, {
      code: "INVALID_SSO_STATE",
    });
  }

  const ageMs = Date.now() - Number(payload.iat || 0);
  if (
    String(payload.code || "").toUpperCase() !==
      String(expectedCode || "").toUpperCase() ||
    !Number.isFinite(ageMs) ||
    ageMs > SSO_STATE_TTL_MS ||
    ageMs < -60000
  ) {
    throw new AppError("SSO state expired or mismatched provider", 401, {
      code: "INVALID_SSO_STATE",
    });
  }

  return payload;
}

function verifySsoCallbackSignature(signature, providerCode, email, sub) {
  const rawSig = String(signature || "").trim();
  const normalizedSig = rawSig.startsWith("sha256=")
    ? rawSig.slice(7)
    : rawSig;
  const expected = crypto
    .createHmac("sha256", getSsoStateSecret())
    .update(
      `${String(providerCode).toUpperCase()}:${email}:${String(sub || "")}`
    )
    .digest("hex");

  if (!safeTimingEqualStrings(normalizedSig.toLowerCase(), expected)) {
    throw new AppError("Invalid SSO callback signature", 401, {
      code: "INVALID_SSO_SIGNATURE",
    });
  }
}

function sanitizeSsoProvider(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    issuer_url: row.issuer_url,
    client_id: row.client_id,
    authorization_endpoint: row.authorization_endpoint,
    token_endpoint: row.token_endpoint,
    jwks_uri: row.jwks_uri || null,
    auto_provision_role: row.auto_provision_role || "Student",
    is_active: Boolean(Number(row.is_active) === 1),
    created_at: row.created_at || null,
  };
}

function resolveSafeSsoRole(autoProvisionRole) {
  const key = String(autoProvisionRole || "").trim().toLowerCase();
  return SAFE_SSO_PROVISION_ROLES.get(key) || "Student";
}

async function listActiveSsoProviders() {
  const [rows] = await db.query(
    `SELECT id, code, name, issuer_url, client_id, authorization_endpoint,
            token_endpoint, jwks_uri, auto_provision_role, is_active, created_at
     FROM sso_providers
     WHERE is_active = 1
     ORDER BY id ASC`
  );
  return (rows || []).map(sanitizeSsoProvider);
}

async function getSsoAuthorizeUrl({ code, redirectUri } = {}) {
  const [rows] = await db.query(
    `SELECT id, code, name, issuer_url, client_id, authorization_endpoint,
            token_endpoint, jwks_uri, auto_provision_role, is_active, created_at
     FROM sso_providers
     WHERE UPPER(code) = UPPER(?) AND is_active = 1
     LIMIT 1`,
    [String(code || "").trim()]
  );

  if (!rows || rows.length === 0) {
    throw new AppError("SSO provider not found or inactive", 404, {
      code: "SSO_PROVIDER_NOT_FOUND",
    });
  }

  const provider = rows[0];
  const state = signSsoState(provider.code);
  let authorizeUrl;
  try {
    const url = new URL(provider.authorization_endpoint);
    url.searchParams.set("client_id", provider.client_id);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid profile email");
    url.searchParams.set("state", state);
    if (redirectUri) {
      url.searchParams.set("redirect_uri", String(redirectUri));
    }
    authorizeUrl = url.toString();
  } catch {
    const sep = provider.authorization_endpoint.includes("?") ? "&" : "?";
    const params = new URLSearchParams({
      client_id: provider.client_id,
      response_type: "code",
      scope: "openid profile email",
      state,
    });
    if (redirectUri) {
      params.set("redirect_uri", String(redirectUri));
    }
    authorizeUrl = `${provider.authorization_endpoint}${sep}${params.toString()}`;
  }

  return {
    provider: sanitizeSsoProvider(provider),
    authorize_url: authorizeUrl,
    state,
  };
}

async function ensureMemberForSsoUser({ userId, fullName, email, role }) {
  try {
    let memberRows;
    try {
      [memberRows] = await db.query(
        "SELECT id, user_id FROM members WHERE user_id = ? OR email = ? LIMIT 1",
        [userId, email]
      );
    } catch (err) {
      if (err && err.code === "ER_BAD_FIELD_ERROR") {
        [memberRows] = await db.query(
          "SELECT id FROM members WHERE email = ? LIMIT 1",
          [email]
        );
      } else {
        throw err;
      }
    }

    if (memberRows && memberRows.length > 0) {
      const existing = memberRows[0];
      if (userId && (existing.user_id === null || existing.user_id === undefined)) {
        try {
          await db.query(
            "UPDATE members SET user_id = ? WHERE id = ? AND user_id IS NULL",
            [userId, existing.id]
          );
        } catch (err) {
          if (!err || err.code !== "ER_BAD_FIELD_ERROR") throw err;
        }
      }
      return existing.id;
    }

    const upperRole = String(role || "").trim().toUpperCase();
    const membershipType =
      upperRole === "FACULTY"
        ? "Faculty"
        : upperRole === "PUBLIC"
        ? "Public"
        : "Student";

    let tierId = null;
    try {
      const tierCode =
        upperRole === "FACULTY"
          ? "FACULTY"
          : upperRole === "PUBLIC"
          ? "PUBLIC"
          : "STUDENT";
      const [tierRows] = await db.query(
        "SELECT id FROM membership_tiers WHERE code IN (?, 'STANDARD') ORDER BY (code = ?) DESC LIMIT 1",
        [tierCode, tierCode]
      );
      tierId = tierRows?.[0]?.id || null;
    } catch (err) {
      if (!err || err.code !== "ER_NO_SUCH_TABLE") throw err;
    }

    const publicId = generateUlid();
    const year = new Date().getUTCFullYear();
    const suffix = userId
      ? String(userId).padStart(5, "0")
      : String(crypto.randomInt(10000, 99999));
    const memberCode = `LIB-${year}-${suffix}`;
    const joinDate = new Date().toISOString().slice(0, 10);

    try {
      const [res] = await db.query(
        `INSERT INTO members
         (public_id, member_code, user_id, home_branch_id, tier_id, full_name, email, membership_type, join_date, status)
         VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, 'ACTIVE')`,
        [
          publicId,
          memberCode,
          userId,
          tierId,
          fullName,
          email,
          membershipType,
          joinDate,
        ]
      );
      return res?.insertId || null;
    } catch (err) {
      if (err && err.code === "ER_BAD_FIELD_ERROR") {
        const [res] = await db.query(
          `INSERT INTO members (full_name, email, membership_type, join_date)
           VALUES (?, ?, ?, ?)`,
          [fullName, email, membershipType, joinDate]
        );
        return res?.insertId || null;
      }
      throw err;
    }
  } catch (err) {
    if (
      err &&
      (err.code === "ER_NO_SUCH_TABLE" || err.code === "ER_BAD_FIELD_ERROR")
    ) {
      return null;
    }
    logger.warn({ err, email }, "SSO member provisioning skipped");
    return null;
  }
}

async function ssoCallback({
  code,
  email,
  full_name,
  sub,
  id_token_claims,
  state,
  signature,
  userAgent,
  ip,
  requestId,
} = {}) {
  const [providerRows] = await db.query(
    `SELECT * FROM sso_providers
     WHERE UPPER(code) = UPPER(?) AND is_active = 1
     LIMIT 1`,
    [String(code || "").trim()]
  );

  if (!providerRows || providerRows.length === 0) {
    throw new AppError("SSO provider not found or inactive", 404, {
      code: "SSO_PROVIDER_NOT_FOUND",
    });
  }

  const provider = providerRows[0];
  const claims =
    id_token_claims && typeof id_token_claims === "object"
      ? id_token_claims
      : {};

  const resolvedEmail = String(email || claims.email || "")
    .trim()
    .toLowerCase();
  if (!resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
    throw new AppError("Valid email claim is required for SSO callback", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const resolvedSub = String(sub || claims.sub || "").trim();
  const resolvedName =
    String(full_name || claims.name || claims.full_name || "").trim() ||
    resolvedEmail.split("@")[0];

  if (claims.iss) {
    const normalizedClaimIss = String(claims.iss).trim().replace(/\/+$/, "");
    const normalizedProviderIss = String(provider.issuer_url || "")
      .trim()
      .replace(/\/+$/, "");
    if (normalizedClaimIss !== normalizedProviderIss) {
      throw new AppError("SSO token issuer mismatch", 401, {
        code: "INVALID_SSO_CLAIMS",
      });
    }
  }

  if (claims.aud !== undefined && claims.aud !== null) {
    const audList = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audList.map(String).includes(String(provider.client_id))) {
      throw new AppError("SSO token audience mismatch", 401, {
        code: "INVALID_SSO_CLAIMS",
      });
    }
  }

  if (state) {
    verifySsoState(state, provider.code);
  }

  if (signature) {
    verifySsoCallbackSignature(
      signature,
      provider.code,
      resolvedEmail,
      resolvedSub
    );
  }

  const allowClaimsCallback =
    process.env.SSO_ALLOW_CLAIMS_CALLBACK === "true" ||
    process.env.NODE_ENV !== "production";

  if (!signature && !allowClaimsCallback) {
    throw new AppError(
      "Direct SSO claims callback is disabled in production",
      403,
      { code: "SSO_CALLBACK_DISABLED" }
    );
  }

  const [existingUsers] = await db.query(
    "SELECT * FROM users WHERE email = ? LIMIT 1",
    [resolvedEmail]
  );

  let user;
  let autoProvisioned = false;

  if (existingUsers && existingUsers.length > 0) {
    user = existingUsers[0];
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
  } else {
    const safeRole = resolveSafeSsoRole(provider.auto_provision_role);
    const randomPassHash = await bcrypt.hash(
      crypto.randomBytes(32).toString("hex"),
      BCRYPT_ROUNDS
    );
    const publicId = generateUlid();

    let insertResult;
    try {
      [insertResult] = await db.query(
        `INSERT INTO users (public_id, full_name, email, password, phone, role, status)
         VALUES (?, ?, ?, ?, NULL, ?, 'ACTIVE')`,
        [publicId, resolvedName, resolvedEmail, randomPassHash, safeRole]
      );
    } catch (err) {
      if (err && err.code === "ER_BAD_FIELD_ERROR") {
        [insertResult] = await db.query(
          `INSERT INTO users (full_name, email, password, phone, role)
           VALUES (?, ?, ?, NULL, ?)`,
          [resolvedName, resolvedEmail, randomPassHash, safeRole]
        );
      } else {
        throw err;
      }
    }

    const newUserId = insertResult?.insertId || null;
    if (newUserId) {
      await safeSyncUserRole(newUserId, safeRole);
    }

    user = {
      id: newUserId,
      public_id: publicId,
      full_name: resolvedName,
      email: resolvedEmail,
      role: safeRole,
      status: "ACTIVE",
    };
    autoProvisioned = true;
  }

  await ensureMemberForSsoUser({
    userId: user.id,
    fullName: user.full_name || resolvedName,
    email: resolvedEmail,
    role: user.role,
  });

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
    action: "SSO_LOGIN",
    entity_type: "users",
    entity_id: String(user.id),
    after_json: {
      provider_code: provider.code,
      email: user.email,
      sub: resolvedSub || null,
      auto_provisioned: autoProvisioned,
      family_id: session.familyId,
    },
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
    provider: sanitizeSsoProvider(provider),
    auto_provisioned: autoProvisioned,
  };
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
  getMfaStatus,
  setupMfa,
  verifyMfa,
  disableMfa,
  listActiveSsoProviders,
  getSsoAuthorizeUrl,
  ssoCallback,
  signSsoState,
  verifySsoState,
  resolveSafeSsoRole,
};
