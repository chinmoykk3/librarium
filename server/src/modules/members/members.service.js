const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const db = require("../../config/db");
const { recordAudit } = require("../../services/auditService");
const { parseCsvText } = require("../catalog/catalog.service");
const { AppError } = require("../../middleware/errorHandler");
const { encodeCode128B } = require("../../utils/code128");

const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ALLOWED_MEMBER_STATUSES = new Set([
  "ACTIVE",
  "SUSPENDED",
  "EXPIRED",
  "ALUMNI",
  "CLEARED",
]);

const ALLOWED_CARD_ISSUE_REASONS = new Set([
  "NEW_ENROLLMENT",
  "RENEWAL",
  "LOST_REPLACEMENT",
  "DAMAGED_REPLACEMENT",
  "NAME_UPDATE",
  "REISSUE",
]);

const ALLOWED_CARD_REVOKE_STATUSES = new Set([
  "LOST",
  "DAMAGED",
  "REVOKED",
  "EXPIRED",
]);

const ALLOWED_CARD_FILTER_STATUSES = new Set([
  "ACTIVE",
  "LOST",
  "DAMAGED",
  "REVOKED",
  "EXPIRED",
]);

const ALLOWED_SORT_MAP = {
  "created_at:desc": "m.created_at DESC, m.id DESC",
  "created_at:asc": "m.created_at ASC, m.id ASC",
  "id:desc": "m.id DESC",
  "id:asc": "m.id ASC",
  "full_name:asc": "m.full_name ASC, m.id ASC",
  "full_name:desc": "m.full_name DESC, m.id DESC",
  "join_date:desc": "m.join_date DESC, m.id DESC",
  "join_date:asc": "m.join_date ASC, m.id ASC",
};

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

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, "\\$&");
}

function normalizeOptionalString(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
}

function parseNonNegativeInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw new AppError(`${fieldName} must be an integer >= 0`, 400, {
      code: "VALIDATION_ERROR",
    });
  }
  return num;
}

function formatDateYmd(dateInput) {
  if (!dateInput) return "N/A";
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toISOString().slice(0, 10);
}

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
 * Generates a unique institutional member_code like LIB-2026-00042.
 */
async function generateMemberCode(conn) {
  const year = new Date().getUTCFullYear();
  const [[row]] = await conn.query(
    "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM members"
  );
  let seq = Number(row?.next_id || 1);

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate =
      attempt < 5
        ? `LIB-${year}-${String(seq + attempt).padStart(5, "0")}`
        : `LIB-${year}-${crypto.randomInt(10000, 99999)}`;

    const [existing] = await conn.query(
      "SELECT id FROM members WHERE member_code = ?",
      [candidate]
    );
    if (!existing.length) {
      return candidate;
    }
  }

  return `LIB-${year}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

/**
 * Resolves membership tier by tier_id or membership_type string.
 */
async function resolveTier(conn, tierId, membershipType) {
  if (tierId !== undefined && tierId !== null && String(tierId).trim() !== "") {
    const parsedId = Number(tierId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      throw new AppError("tier_id must be a positive integer", 400, {
        code: "VALIDATION_ERROR",
      });
    }
    const [rows] = await conn.query(
      "SELECT * FROM membership_tiers WHERE id = ?",
      [parsedId]
    );
    if (!rows.length) {
      throw new AppError("Membership tier not found", 404, {
        code: "TIER_NOT_FOUND",
      });
    }
    return rows[0];
  }

  if (membershipType && String(membershipType).trim() !== "") {
    const key = String(membershipType).trim();
    const [rows] = await conn.query(
      "SELECT * FROM membership_tiers WHERE UPPER(code) = UPPER(?) OR LOWER(name) = LOWER(?) LIMIT 1",
      [key, key]
    );
    if (rows.length) {
      return rows[0];
    }
  }

  const [fallbackRows] = await conn.query(
    "SELECT * FROM membership_tiers WHERE UPPER(code) IN ('STUDENT', 'STANDARD') ORDER BY id ASC LIMIT 1"
  );
  if (fallbackRows.length) {
    return fallbackRows[0];
  }

  const [anyRows] = await conn.query(
    "SELECT * FROM membership_tiers ORDER BY id ASC LIMIT 1"
  );
  if (!anyRows.length) {
    throw new AppError("No membership tiers configured", 500, {
      code: "TIERS_NOT_CONFIGURED",
    });
  }
  return anyRows[0];
}

/**
 * Resolves a single active member by numeric id, public_id, or member_code.
 */
async function findMemberByIdentifier(identifier, executor = db, { lock = false } = {}) {
  const raw = String(identifier || "").trim();
  if (!raw) {
    throw new AppError("Member identifier is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  let whereCol = "m.public_id";
  let param = raw;
  if (/^\d+$/.test(raw)) {
    whereCol = "m.id";
    param = Number(raw);
  } else if (raw.toUpperCase().startsWith("LIB-")) {
    whereCol = "m.member_code";
    param = raw.toUpperCase();
  }

  const lockSql = lock ? "FOR UPDATE" : "";
  const [rows] = await executor.query(
    `
    SELECT
      m.*,
      mt.code AS tier_code,
      mt.name AS tier_name,
      mt.max_active_loans,
      mt.loan_days,
      mt.fine_per_day_paise,
      br.code AS branch_code,
      br.name AS branch_name
    FROM members m
    LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
    LEFT JOIN branches br ON br.id = m.home_branch_id
    WHERE ${whereCol} = ? AND m.deleted_at IS NULL
    ${lockSql}
    `,
    [param]
  );

  if (!rows.length) {
    throw new AppError("Member not found", 404, { code: "MEMBER_NOT_FOUND" });
  }
  return rows[0];
}

/**
 * Computes active loans and unpaid fines summary for a member.
 */
async function getMemberObligations(memberId, executor = db) {
  const [[loanRow]] = await executor.query(
    `
    SELECT COUNT(*) AS active_loans
    FROM borrowings
    WHERE member_id = ? AND status IN ('Issued', 'ISSUED', 'OVERDUE')
    `,
    [memberId]
  );

  const [[fineRow]] = await executor.query(
    `
    SELECT
      COUNT(*) AS unpaid_fines_count,
      COALESCE(SUM(GREATEST(assessed_paise - paid_paise - waived_paise, 0)), 0) AS unpaid_paise
    FROM fines
    WHERE member_id = ? AND status IN ('PENDING', 'PARTIAL')
    `,
    [memberId]
  );

  const [[legacyRow]] = await executor.query(
    `
    SELECT
      COUNT(*) AS legacy_unpaid_count,
      COALESCE(SUM(ROUND(b.fine * 100)), 0) AS legacy_unpaid_paise
    FROM borrowings b
    WHERE b.member_id = ?
      AND b.fine > 0
      AND COALESCE(b.fine_paid, 0) = 0
      AND NOT EXISTS (SELECT 1 FROM fines f WHERE f.borrowing_id = b.id)
    `,
    [memberId]
  );

  const activeLoans = Number(loanRow?.active_loans || 0);
  const unpaidFinesCount =
    Number(fineRow?.unpaid_fines_count || 0) +
    Number(legacyRow?.legacy_unpaid_count || 0);
  const unpaidPaise =
    Number(fineRow?.unpaid_paise || 0) +
    Number(legacyRow?.legacy_unpaid_paise || 0);

  return {
    active_loans: activeLoans,
    unpaid_fines_count: unpaidFinesCount,
    unpaid_paise: unpaidPaise,
  };
}

/**
 * Helper to build PDF buffer from PDFKit document.
 */
function buildPdfBuffer(docOptions, drawFn) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument(docOptions);
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    Promise.resolve(drawFn(doc))
      .then(() => doc.end())
      .catch(reject);
  });
}

// ==========================================
// Membership Tiers
// ==========================================

async function listMembershipTiers(query = {}) {
  const activeOnly =
    query.activeOnly === true ||
    query.activeOnly === "true" ||
    query.activeOnly === "1";

  const whereSql = activeOnly ? "WHERE is_active = 1" : "";
  const [rows] = await db.query(
    `SELECT * FROM membership_tiers ${whereSql} ORDER BY id ASC`
  );
  return rows;
}

async function createMembershipTier(payload = {}, actor = {}) {
  const code = typeof payload.code === "string" ? payload.code.trim().toUpperCase() : "";
  const name = typeof payload.name === "string" ? payload.name.trim() : "";

  if (!code || !/^[A-Z0-9_]{2,30}$/.test(code)) {
    throw new AppError(
      "Tier code is required (2-30 uppercase alphanumeric/underscore characters)",
      400,
      { code: "VALIDATION_ERROR" }
    );
  }
  if (!name) {
    throw new AppError("Tier name is required", 400, { code: "VALIDATION_ERROR" });
  }

  const maxActiveLoans =
    payload.max_active_loans !== undefined
      ? parseNonNegativeInt(payload.max_active_loans, "max_active_loans")
      : 3;
  const maxReservations =
    payload.max_reservations !== undefined
      ? parseNonNegativeInt(payload.max_reservations, "max_reservations")
      : 3;
  const loanDays =
    payload.loan_days !== undefined
      ? parseNonNegativeInt(payload.loan_days, "loan_days")
      : 14;
  const maxRenewals =
    payload.max_renewals !== undefined
      ? parseNonNegativeInt(payload.max_renewals, "max_renewals")
      : 2;
  const graceDays =
    payload.grace_days !== undefined
      ? parseNonNegativeInt(payload.grace_days, "grace_days")
      : 0;
  const finePerDayPaise =
    payload.fine_per_day_paise !== undefined
      ? parseNonNegativeInt(payload.fine_per_day_paise, "fine_per_day_paise")
      : 500;
  const maxFineCapPaise =
    payload.max_fine_cap_paise !== undefined
      ? parseNonNegativeInt(payload.max_fine_cap_paise, "max_fine_cap_paise")
      : 50000;
  const annualFeePaise =
    payload.annual_fee_paise !== undefined
      ? parseNonNegativeInt(payload.annual_fee_paise, "annual_fee_paise")
      : 0;
  const isActive = payload.is_active === undefined ? true : Boolean(payload.is_active);

  return db.withTransaction(async (conn) => {
    const [result] = await conn.query(
      `
      INSERT INTO membership_tiers (
        code,
        name,
        max_active_loans,
        max_reservations,
        loan_days,
        max_renewals,
        grace_days,
        fine_per_day_paise,
        max_fine_cap_paise,
        annual_fee_paise,
        is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        code,
        name,
        maxActiveLoans,
        maxReservations,
        loanDays,
        maxRenewals,
        graceDays,
        finePerDayPaise,
        maxFineCapPaise,
        annualFeePaise,
        isActive ? 1 : 0,
      ]
    );

    const [[created]] = await conn.query(
      "SELECT * FROM membership_tiers WHERE id = ?",
      [result.insertId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "TIER_CREATED",
        entityType: "membership_tiers",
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

async function updateMembershipTier(tierId, payload = {}, actor = {}) {
  const id = Number(tierId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError("Invalid membership tier id", 400, { code: "VALIDATION_ERROR" });
  }

  return db.withTransaction(async (conn) => {
    const [[existing]] = await conn.query(
      "SELECT * FROM membership_tiers WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!existing) {
      throw new AppError("Membership tier not found", 404, { code: "TIER_NOT_FOUND" });
    }

    const updates = {};
    if (payload.code !== undefined) {
      const code = String(payload.code || "").trim().toUpperCase();
      if (!/^[A-Z0-9_]{2,30}$/.test(code)) {
        throw new AppError("Invalid tier code", 400, { code: "VALIDATION_ERROR" });
      }
      updates.code = code;
    }
    if (payload.name !== undefined) {
      const name = String(payload.name || "").trim();
      if (!name) {
        throw new AppError("Tier name cannot be empty", 400, { code: "VALIDATION_ERROR" });
      }
      updates.name = name;
    }

    const intFields = [
      "max_active_loans",
      "max_reservations",
      "loan_days",
      "max_renewals",
      "grace_days",
      "fine_per_day_paise",
      "max_fine_cap_paise",
      "annual_fee_paise",
    ];
    for (const field of intFields) {
      if (payload[field] !== undefined) {
        updates[field] = parseNonNegativeInt(payload[field], field);
      }
    }

    if (payload.is_active !== undefined) {
      updates.is_active = payload.is_active ? 1 : 0;
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) {
      throw new AppError("No valid fields provided for update", 400, {
        code: "VALIDATION_ERROR",
      });
    }

    const setClause = keys.map((k) => `${k} = ?`).join(", ");
    await conn.query(`UPDATE membership_tiers SET ${setClause} WHERE id = ?`, [
      ...keys.map((k) => updates[k]),
      id,
    ]);

    const [[updated]] = await conn.query(
      "SELECT * FROM membership_tiers WHERE id = ?",
      [id]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "TIER_UPDATED",
        entityType: "membership_tiers",
        entityId: String(id),
        before: existing,
        after: updated,
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return updated;
  });
}

// ==========================================
// Members CRUD & Blocks
// ==========================================

async function listMembers(query = {}) {
  const { page, limit, offset, sortKey, orderBySql } = parsePagination(query);

  const conditions = ["m.deleted_at IS NULL"];
  const params = [];

  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    conditions.push(
      "(m.full_name LIKE ? OR m.email LIKE ? OR m.member_code LIKE ? OR m.phone LIKE ? OR m.department LIKE ?)"
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  if (query.status) {
    const status = String(query.status).trim().toUpperCase();
    if (!ALLOWED_MEMBER_STATUSES.has(status)) {
      throw new AppError(`Invalid member status filter: ${status}`, 400, {
        code: "VALIDATION_ERROR",
      });
    }
    conditions.push("m.status = ?");
    params.push(status);
  }

  if (query.tier_id) {
    const tierId = Number(query.tier_id);
    if (!Number.isInteger(tierId) || tierId <= 0) {
      throw new AppError("tier_id must be a positive integer", 400, {
        code: "VALIDATION_ERROR",
      });
    }
    conditions.push("m.tier_id = ?");
    params.push(tierId);
  }

  if (query.home_branch_id) {
    const branchId = Number(query.home_branch_id);
    if (!Number.isInteger(branchId) || branchId <= 0) {
      throw new AppError("home_branch_id must be a positive integer", 400, {
        code: "VALIDATION_ERROR",
      });
    }
    conditions.push("m.home_branch_id = ?");
    params.push(branchId);
  }

  const whereSql = conditions.join(" AND ");

  const [[countRow]] = await db.query(
    `SELECT COUNT(*) AS total FROM members m WHERE ${whereSql}`,
    params
  );
  const total = Number(countRow?.total || 0);

  const [rows] = await db.query(
    `
    SELECT
      m.*,
      mt.code AS tier_code,
      mt.name AS tier_name,
      br.code AS branch_code,
      br.name AS branch_name
    FROM members m
    LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
    LEFT JOIN branches br ON br.id = m.home_branch_id
    WHERE ${whereSql}
    ORDER BY ${orderBySql}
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
      sort: sortKey,
    },
  };
}

async function getMemberDetails(identifier) {
  const member = await findMemberByIdentifier(identifier);
  const obligations = await getMemberObligations(member.id);
  return {
    ...member,
    ...obligations,
  };
}

async function createMember(payload = {}, actor = {}) {
  const fullName =
    typeof payload.full_name === "string" ? payload.full_name.trim() : "";
  if (!fullName) {
    throw new AppError("Member full_name is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email || !EMAIL_REGEX.test(email)) {
    throw new AppError("A valid email address is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const status = payload.status
    ? String(payload.status).trim().toUpperCase()
    : "ACTIVE";
  if (!ALLOWED_MEMBER_STATUSES.has(status)) {
    throw new AppError("Invalid member status", 400, { code: "VALIDATION_ERROR" });
  }

  const homeBranchId = payload.home_branch_id ? Number(payload.home_branch_id) : 1;
  if (!Number.isInteger(homeBranchId) || homeBranchId <= 0) {
    throw new AppError("home_branch_id must be a positive integer", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const joinDate =
    normalizeOptionalString(payload.join_date) ||
    new Date().toISOString().slice(0, 10);

  let expiryDate = null;
  if (payload.expiry_date !== undefined) {
    expiryDate = normalizeOptionalString(payload.expiry_date);
  } else {
    const exp = new Date(`${joinDate}T00:00:00.000Z`);
    if (!Number.isNaN(exp.getTime())) {
      exp.setUTCFullYear(exp.getUTCFullYear() + 1);
      expiryDate = exp.toISOString().slice(0, 10);
    }
  }

  const phone = normalizeOptionalString(payload.phone);
  const address = normalizeOptionalString(payload.address);
  const department = normalizeOptionalString(payload.department);
  const publicId = generateUlid();

  return db.withTransaction(async (conn) => {
    const [branchRows] = await conn.query(
      "SELECT id FROM branches WHERE id = ?",
      [homeBranchId]
    );
    if (!branchRows.length) {
      throw new AppError("Home branch not found", 404, {
        code: "BRANCH_NOT_FOUND",
      });
    }

    const tier = await resolveTier(conn, payload.tier_id, payload.membership_type);
    const membershipType =
      normalizeOptionalString(payload.membership_type) || tier.name || tier.code;

    const memberCode =
      normalizeOptionalString(payload.member_code)?.toUpperCase() ||
      (await generateMemberCode(conn));

    const [insertRes] = await conn.query(
      `
      INSERT INTO members (
        public_id,
        member_code,
        home_branch_id,
        tier_id,
        full_name,
        email,
        phone,
        department,
        address,
        membership_type,
        join_date,
        expiry_date,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        publicId,
        memberCode,
        homeBranchId,
        tier.id,
        fullName,
        email,
        phone,
        department,
        address,
        membershipType,
        joinDate,
        expiryDate,
        status,
      ]
    );

    const created = await findMemberByIdentifier(insertRes.insertId, conn);

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "MEMBER_CREATED",
        entityType: "members",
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

async function updateMember(identifier, payload = {}, actor = {}) {
  return db.withTransaction(async (conn) => {
    const existing = await findMemberByIdentifier(identifier, conn, { lock: true });

    const updates = {};
    if (payload.full_name !== undefined) {
      const fullName = String(payload.full_name || "").trim();
      if (!fullName) {
        throw new AppError("full_name cannot be empty", 400, {
          code: "VALIDATION_ERROR",
        });
      }
      updates.full_name = fullName;
    }

    if (payload.email !== undefined) {
      const email = String(payload.email || "").trim().toLowerCase();
      if (!email || !EMAIL_REGEX.test(email)) {
        throw new AppError("A valid email address is required", 400, {
          code: "VALIDATION_ERROR",
        });
      }
      updates.email = email;
    }

    if (payload.phone !== undefined) {
      updates.phone = normalizeOptionalString(payload.phone);
    }
    if (payload.address !== undefined) {
      updates.address = normalizeOptionalString(payload.address);
    }
    if (payload.department !== undefined) {
      updates.department = normalizeOptionalString(payload.department);
    }
    if (payload.join_date !== undefined) {
      updates.join_date = normalizeOptionalString(payload.join_date);
    }
    if (payload.expiry_date !== undefined) {
      updates.expiry_date = normalizeOptionalString(payload.expiry_date);
    }

    if (payload.home_branch_id !== undefined) {
      const branchId = Number(payload.home_branch_id);
      if (!Number.isInteger(branchId) || branchId <= 0) {
        throw new AppError("home_branch_id must be a positive integer", 400, {
          code: "VALIDATION_ERROR",
        });
      }
      const [branchRows] = await conn.query(
        "SELECT id FROM branches WHERE id = ?",
        [branchId]
      );
      if (!branchRows.length) {
        throw new AppError("Home branch not found", 404, {
          code: "BRANCH_NOT_FOUND",
        });
      }
      updates.home_branch_id = branchId;
    }

    if (payload.tier_id !== undefined) {
      const tier = await resolveTier(conn, payload.tier_id, payload.membership_type);
      updates.tier_id = tier.id;
      if (payload.membership_type === undefined) {
        updates.membership_type = tier.name || tier.code;
      }
    }

    if (payload.membership_type !== undefined) {
      updates.membership_type =
        normalizeOptionalString(payload.membership_type) || existing.membership_type;
      if (payload.tier_id === undefined) {
        const tier = await resolveTier(conn, null, updates.membership_type);
        updates.tier_id = tier.id;
      }
    }

    if (payload.status !== undefined) {
      const status = String(payload.status || "").trim().toUpperCase();
      if (!ALLOWED_MEMBER_STATUSES.has(status)) {
        throw new AppError("Invalid member status", 400, {
          code: "VALIDATION_ERROR",
        });
      }
      updates.status = status;
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) {
      throw new AppError("No valid fields provided for update", 400, {
        code: "VALIDATION_ERROR",
      });
    }

    const setClause = keys.map((k) => `${k} = ?`).join(", ");
    await conn.query(`UPDATE members SET ${setClause} WHERE id = ?`, [
      ...keys.map((k) => updates[k]),
      existing.id,
    ]);

    const updated = await findMemberByIdentifier(existing.id, conn);

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "MEMBER_UPDATED",
        entityType: "members",
        entityId: String(existing.id),
        before: existing,
        after: updated,
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return updated;
  });
}

async function deleteMember(identifier, actor = {}) {
  return db.withTransaction(async (conn) => {
    const existing = await findMemberByIdentifier(identifier, conn, { lock: true });
    const obligations = await getMemberObligations(existing.id, conn);

    if (obligations.active_loans > 0) {
      throw new AppError(
        `Cannot delete member with ${obligations.active_loans} active loan(s)`,
        409,
        { code: "MEMBER_HAS_ACTIVE_LOANS", details: obligations }
      );
    }

    if (obligations.unpaid_fines_count > 0 || obligations.unpaid_paise > 0) {
      throw new AppError(
        `Cannot delete member with ${obligations.unpaid_fines_count} unpaid fine(s)`,
        409,
        { code: "MEMBER_HAS_UNPAID_FINES", details: obligations }
      );
    }

    await conn.query("UPDATE members SET deleted_at = NOW() WHERE id = ?", [
      existing.id,
    ]);

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "MEMBER_DELETED",
        entityType: "members",
        entityId: String(existing.id),
        before: existing,
        after: { deleted: true },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      id: existing.id,
      public_id: existing.public_id,
      member_code: existing.member_code,
      deleted: true,
    };
  });
}

async function setMemberBlock(identifier, blocked, payload = {}, actor = {}) {
  const targetStatus = blocked ? "SUSPENDED" : "ACTIVE";
  const reason = normalizeOptionalString(payload?.reason);

  return db.withTransaction(async (conn) => {
    const existing = await findMemberByIdentifier(identifier, conn, { lock: true });

    await conn.query("UPDATE members SET status = ? WHERE id = ?", [
      targetStatus,
      existing.id,
    ]);

    const updated = await findMemberByIdentifier(existing.id, conn);

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: blocked ? "MEMBER_BLOCKED" : "MEMBER_UNBLOCKED",
        entityType: "members",
        entityId: String(existing.id),
        before: { status: existing.status },
        after: { status: targetStatus, reason },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return updated;
  });
}

// ==========================================
// Identity Card Issuance & Barcode Scanner
// ==========================================

async function getMemberActiveCard(memberId, executor = db) {
  try {
    const [rows] = await executor.query(
      `
      SELECT *
      FROM member_cards
      WHERE member_id = ? AND status = 'ACTIVE'
      ORDER BY id DESC
      LIMIT 1
      `,
      [memberId]
    );
    return rows[0] || null;
  } catch (err) {
    if (err && err.code === "ER_NO_SUCH_TABLE") return null;
    throw err;
  }
}

async function listMemberCardsRegistry(query = {}) {
  const { page, limit, offset } = parsePagination(query);
  const conditions = ["m.deleted_at IS NULL"];
  const params = [];

  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    conditions.push(
      "(mc.card_number LIKE ? OR mc.barcode_value LIKE ? OR m.full_name LIKE ? OR m.member_code LIKE ? OR m.email LIKE ?)"
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  if (query.status) {
    const status = String(query.status).trim().toUpperCase();
    if (!ALLOWED_CARD_FILTER_STATUSES.has(status)) {
      throw new AppError(`Invalid card status filter: ${status}`, 400, {
        code: "VALIDATION_ERROR",
      });
    }
    conditions.push("mc.status = ?");
    params.push(status);
  }

  const whereSql = conditions.join(" AND ");

  const [[countRow]] = await db.query(
    `
    SELECT COUNT(*) AS total
    FROM member_cards mc
    JOIN members m ON m.id = mc.member_id
    WHERE ${whereSql}
    `,
    params
  );
  const total = Number(countRow?.total || 0);

  const [rows] = await db.query(
    `
    SELECT
      mc.*,
      m.public_id AS member_public_id,
      m.member_code,
      m.full_name,
      m.email,
      m.phone,
      m.department,
      m.status AS member_status,
      mt.name AS tier_name,
      mt.code AS tier_code,
      br.name AS branch_name,
      br.code AS branch_code
    FROM member_cards mc
    JOIN members m ON m.id = mc.member_id
    LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
    LEFT JOIN branches br ON br.id = m.home_branch_id
    WHERE ${whereSql}
    ORDER BY mc.issued_at DESC, mc.id DESC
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
      sort: "issued_at:desc",
    },
  };
}

async function listMemberCards(identifier) {
  const member = await findMemberByIdentifier(identifier);
  const [cards] = await db.query(
    `
    SELECT
      mc.*,
      u.full_name AS issued_by_name
    FROM member_cards mc
    LEFT JOIN users u ON u.id = mc.issued_by_user_id
    WHERE mc.member_id = ?
    ORDER BY mc.reissue_number DESC, mc.id DESC
    `,
    [member.id]
  );

  const activeCard = cards.find((c) => c.status === "ACTIVE") || null;
  return {
    member,
    active_card: activeCard,
    cards,
  };
}

async function issueMemberCard(identifier, payload = {}, actor = {}) {
  const issueReason = payload.issue_reason
    ? String(payload.issue_reason).trim().toUpperCase()
    : "NEW_ENROLLMENT";
  if (!ALLOWED_CARD_ISSUE_REASONS.has(issueReason)) {
    throw new AppError(`Invalid issue_reason: ${issueReason}`, 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const revokePrevStatus = payload.revoke_previous_status
    ? String(payload.revoke_previous_status).trim().toUpperCase()
    : issueReason === "LOST_REPLACEMENT"
    ? "LOST"
    : issueReason === "DAMAGED_REPLACEMENT"
    ? "DAMAGED"
    : "REVOKED";

  if (!ALLOWED_CARD_REVOKE_STATUSES.has(revokePrevStatus)) {
    throw new AppError(
      `Invalid revoke_previous_status: ${revokePrevStatus}`,
      400,
      { code: "VALIDATION_ERROR" }
    );
  }

  const reissueFeePaise =
    payload.reissue_fee_paise !== undefined && payload.reissue_fee_paise !== null && payload.reissue_fee_paise !== ""
      ? parseNonNegativeInt(payload.reissue_fee_paise, "reissue_fee_paise")
      : 0;

  const notes = normalizeOptionalString(payload.notes);
  const revokeReason =
    normalizeOptionalString(payload.revoke_reason) ||
    `Superseded by ${issueReason}`;

  return db.withTransaction(async (conn) => {
    const member = await findMemberByIdentifier(identifier, conn, { lock: true });
    if (String(member.status || "ACTIVE").toUpperCase() === "SUSPENDED") {
      throw new AppError(
        "Cannot issue an active ID card to a suspended member",
        409,
        { code: "MEMBER_SUSPENDED" }
      );
    }

    const [existingCards] = await conn.query(
      `
      SELECT id, card_number, status, reissue_number
      FROM member_cards
      WHERE member_id = ?
      ORDER BY reissue_number DESC, id DESC
      FOR UPDATE
      `,
      [member.id]
    );

    const activePrev = existingCards.filter((c) => c.status === "ACTIVE");
    if (activePrev.length > 0) {
      await conn.query(
        `
        UPDATE member_cards
        SET status = ?, revoked_at = NOW(), revoke_reason = ?
        WHERE member_id = ? AND status = 'ACTIVE'
        `,
        [revokePrevStatus, revokeReason, member.id]
      );
    }

    const maxReissue = existingCards.reduce(
      (max, row) => Math.max(max, Number(row.reissue_number || 0)),
      0
    );
    const reissueNumber = maxReissue + 1;

    const year = new Date().getUTCFullYear();
    const paddedMember = String(member.id).padStart(5, "0");
    const paddedSeq = String(reissueNumber).padStart(2, "0");
    let cardNumber = `CRD-${year}-${paddedMember}-${paddedSeq}`;
    let barcodeValue = `ID-${paddedMember}-${paddedSeq}`;

    const [dupCheck] = await conn.query(
      "SELECT id FROM member_cards WHERE card_number = ? OR barcode_value = ?",
      [cardNumber, barcodeValue]
    );
    if (dupCheck.length > 0) {
      const randSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
      cardNumber = `CRD-${year}-${paddedMember}-${paddedSeq}-${randSuffix}`;
      barcodeValue = `ID-${paddedMember}-${paddedSeq}-${randSuffix}`;
    }

    let expiresAt = normalizeOptionalString(payload.expires_at);
    if (!expiresAt && member.expiry_date) {
      expiresAt = formatDateYmd(member.expiry_date);
      if (expiresAt === "N/A") expiresAt = null;
    }
    if (!expiresAt) {
      const nextYear = new Date();
      nextYear.setUTCFullYear(nextYear.getUTCFullYear() + 1);
      expiresAt = nextYear.toISOString().slice(0, 10);
    }

    const [insertRes] = await conn.query(
      `
      INSERT INTO member_cards (
        member_id,
        card_number,
        barcode_value,
        status,
        issue_reason,
        reissue_number,
        expires_at,
        issued_by_user_id,
        notes
      ) VALUES (?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?)
      `,
      [
        member.id,
        cardNumber,
        barcodeValue,
        issueReason,
        reissueNumber,
        expiresAt,
        actor.userId ?? null,
        notes,
      ]
    );

    if (reissueFeePaise > 0) {
      await conn.query(
        `
        INSERT INTO fines (
          member_id,
          borrowing_id,
          fine_type,
          assessed_paise,
          paid_paise,
          waived_paise,
          late_days,
          status,
          finalized_at
        ) VALUES (?, NULL, 'CARD_REISSUE', ?, 0, 0, 0, 'PENDING', NOW())
        `,
        [member.id, reissueFeePaise]
      );
    }

    const [[createdCard]] = await conn.query(
      "SELECT * FROM member_cards WHERE id = ?",
      [insertRes.insertId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "MEMBER_CARD_ISSUED",
        entityType: "member_cards",
        entityId: String(createdCard.id),
        before: activePrev[0] || null,
        after: {
          ...createdCard,
          member_id: member.id,
          member_code: member.member_code,
          reissue_fee_paise: reissueFeePaise,
        },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      card: createdCard,
      member,
      reissue_fee_paise: reissueFeePaise,
    };
  });
}

async function revokeMemberCard(cardId, payload = {}, actor = {}) {
  const numericId = Number(cardId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError("Invalid card id", 400, { code: "VALIDATION_ERROR" });
  }

  const nextStatus = payload.status
    ? String(payload.status).trim().toUpperCase()
    : "REVOKED";
  if (!ALLOWED_CARD_REVOKE_STATUSES.has(nextStatus)) {
    throw new AppError(`Invalid revoke status: ${nextStatus}`, 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const reason =
    normalizeOptionalString(payload.reason) ||
    `Marked ${nextStatus} by operator`;

  return db.withTransaction(async (conn) => {
    const [[existing]] = await conn.query(
      "SELECT * FROM member_cards WHERE id = ? FOR UPDATE",
      [numericId]
    );
    if (!existing) {
      throw new AppError("Member ID card not found", 404, {
        code: "CARD_NOT_FOUND",
      });
    }

    if (existing.status !== "ACTIVE") {
      throw new AppError(
        `Card is already ${existing.status}`,
        409,
        { code: "CARD_NOT_ACTIVE" }
      );
    }

    await conn.query(
      `
      UPDATE member_cards
      SET status = ?, revoked_at = NOW(), revoke_reason = ?
      WHERE id = ?
      `,
      [nextStatus, reason, numericId]
    );

    const [[updated]] = await conn.query(
      "SELECT * FROM member_cards WHERE id = ?",
      [numericId]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "MEMBER_CARD_REVOKED",
        entityType: "member_cards",
        entityId: String(numericId),
        before: { status: existing.status },
        after: { status: nextStatus, reason },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return updated;
  });
}

/**
 * Looks up a patron by scanned ID card barcode, card number, member code, or public ID.
 * Returns member profile, scanned card status, obligations, active borrowings, and desk warnings.
 */
async function scanMemberCard(rawCode) {
  const code = typeof rawCode === "string" ? rawCode.trim() : "";
  if (!code) {
    throw new AppError("Scan barcode or member code is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  let matchedCard = null;
  let matchType = "card";

  const [cardRows] = await db.query(
    `
    SELECT *
    FROM member_cards
    WHERE barcode_value = ? OR card_number = ?
    ORDER BY id DESC
    LIMIT 1
    `,
    [code, code]
  );

  let memberId = null;
  if (cardRows.length > 0) {
    matchedCard = cardRows[0];
    memberId = matchedCard.member_id;
  } else {
    matchType = "member_code";
    const [memberRows] = await db.query(
      `
      SELECT id
      FROM members
      WHERE (member_code = ? OR public_id = ?)
        AND deleted_at IS NULL
      LIMIT 1
      `,
      [code, code]
    );
    if (memberRows.length === 0) {
      throw new AppError(
        `No library ID card or patron found for "${code}"`,
        404,
        { code: "CARD_OR_MEMBER_NOT_FOUND" }
      );
    }
    memberId = memberRows[0].id;
    matchedCard = await getMemberActiveCard(memberId);
  }

  const member = await findMemberByIdentifier(memberId);
  const obligations = await getMemberObligations(member.id);

  const [activeBorrowings] = await db.query(
    `
    SELECT
      b.id,
      b.book_id,
      b.copy_id,
      b.issue_date,
      b.due_date,
      b.status,
      b.renewal_count,
      bk.title,
      bk.author,
      bk.isbn,
      bc.barcode AS copy_barcode,
      DATEDIFF(CURDATE(), b.due_date) AS overdue_days
    FROM borrowings b
    JOIN books bk ON bk.id = b.book_id
    LEFT JOIN book_copies bc ON bc.id = b.copy_id
    WHERE b.member_id = ? AND b.status IN ('Issued', 'ISSUED', 'OVERDUE')
    ORDER BY b.due_date ASC, b.id DESC
    `,
    [member.id]
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const warnings = [];

  if (!matchedCard) {
    warnings.push({
      code: "NO_ACTIVE_CARD",
      severity: "warning",
      message: "Patron has no issued identity card on record.",
    });
  } else {
    const cardStatus = String(matchedCard.status || "ACTIVE").toUpperCase();
    if (cardStatus !== "ACTIVE") {
      warnings.push({
        code: "CARD_NOT_ACTIVE",
        severity: "danger",
        message: `Scanned ID card (${matchedCard.card_number}) is ${cardStatus}${
          matchedCard.revoke_reason ? `: ${matchedCard.revoke_reason}` : ""
        }. Do not circulate on this card.`,
      });
    } else if (matchedCard.expires_at) {
      const cardExpiry = formatDateYmd(matchedCard.expires_at);
      if (cardExpiry !== "N/A" && cardExpiry < todayIso) {
        warnings.push({
          code: "CARD_EXPIRED",
          severity: "danger",
          message: `ID card expired on ${cardExpiry}. Reissue required.`,
        });
      }
    }
  }

  const memberStatus = String(member.status || "ACTIVE").toUpperCase();
  if (memberStatus !== "ACTIVE") {
    warnings.push({
      code: "MEMBER_NOT_ACTIVE",
      severity: "danger",
      message: `Patron membership status is ${memberStatus}.`,
    });
  }

  const overdueLoans = activeBorrowings.filter(
    (b) => Number(b.overdue_days || 0) > 0
  );
  if (overdueLoans.length > 0) {
    warnings.push({
      code: "OVERDUE_LOANS",
      severity: "warning",
      message: `${overdueLoans.length} active loan(s) past due date.`,
    });
  }

  if (obligations.unpaid_paise > 0) {
    warnings.push({
      code: "UNPAID_FINES",
      severity: "warning",
      message: `Outstanding unpaid balance: Rs. ${(obligations.unpaid_paise / 100).toFixed(2)}.`,
    });
  }

  const maxLoans = Number(member.max_active_loans ?? 3);
  if (obligations.active_loans >= maxLoans) {
    warnings.push({
      code: "LOAN_LIMIT_REACHED",
      severity: "warning",
      message: `Loan limit reached (${obligations.active_loans} / ${maxLoans}).`,
    });
  }

  const hasHardBlock = warnings.some((w) => w.severity === "danger");

  return {
    scanned_code: code,
    match_type: matchType,
    can_borrow: !hasHardBlock && obligations.active_loans < maxLoans,
    card: matchedCard,
    member,
    obligations: {
      ...obligations,
      max_active_loans: maxLoans,
      max_reservations: Number(member.max_reservations ?? 3),
      loan_days: Number(member.loan_days ?? 14),
    },
    active_borrowings: activeBorrowings,
    warnings,
  };
}

// ==========================================
// PDF Generators (Library ID Card & Clearance)
// ==========================================

async function generateMemberCardPdf(identifier, options = {}) {
  const member = await findMemberByIdentifier(identifier);
  const [settingsRows] = await db.query(
    "SELECT library_name, library_phone, library_email FROM settings LIMIT 1"
  );
  const libraryName = settingsRows[0]?.library_name || "Librarium Institutional Library";
  const memberCode = member.member_code || `LIB-${member.id}`;

  let card = null;
  if (options.cardId) {
    try {
      const [rows] = await db.query(
        "SELECT * FROM member_cards WHERE id = ? AND member_id = ? LIMIT 1",
        [Number(options.cardId), member.id]
      );
      card = rows[0] || null;
    } catch (err) {
      if (err && err.code !== "ER_NO_SUCH_TABLE") throw err;
    }
  } else {
    card = await getMemberActiveCard(member.id);
  }

  const cardNumber = card?.card_number || memberCode;
  const barcodeValue = card?.barcode_value || memberCode;
  const cardStatus = card?.status || member.status || "ACTIVE";
  const validUntil = card?.expires_at
    ? formatDateYmd(card.expires_at)
    : formatDateYmd(member.expiry_date);
  const issuedDate = card?.issued_at
    ? formatDateYmd(card.issued_at)
    : formatDateYmd(member.join_date);

  const encodedBarcode = encodeCode128B(barcodeValue);

  const buffer = await buildPdfBuffer(
    { size: [340, 215], margin: 16, info: { Title: `Library ID Card - ${cardNumber}` } },
    (doc) => {
      // Card outer frame
      doc
        .lineWidth(1.2)
        .strokeColor("#1E293B")
        .rect(8, 8, 324, 199)
        .stroke();

      // Header bar
      doc.rect(8, 8, 324, 34).fill("#0F172A");
      doc
        .fillColor("#F8FAFC")
        .font("Helvetica-Bold")
        .fontSize(11)
        .text("LIBRARIUM", 18, 16, { continued: true })
        .font("Helvetica")
        .fontSize(8)
        .text("  |  INSTITUTIONAL PATRON ID CARD", { align: "left" });

      doc
        .fillColor("#94A3B8")
        .fontSize(7)
        .text(libraryName.slice(0, 46), 18, 30);

      // Member name & code
      doc
        .fillColor("#0F172A")
        .font("Helvetica-Bold")
        .fontSize(13)
        .text(member.full_name, 18, 50, { width: 215 });

      doc
        .fillColor("#1D4ED8")
        .font("Courier-Bold")
        .fontSize(9.5)
        .text(`${memberCode}  ·  ${cardNumber}`, 18, 68);

      // Status box
      const statusColor = cardStatus === "ACTIVE" ? "#15803D" : "#B91C1C";
      doc
        .lineWidth(0.8)
        .strokeColor(statusColor)
        .rect(252, 50, 68, 18)
        .stroke();
      doc
        .fillColor(statusColor)
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(cardStatus, 252, 55, { width: 68, align: "center" });

      // Metadata grid
      doc.fillColor("#475569").font("Helvetica").fontSize(7.5);
      doc.text("TIER", 18, 88);
      doc.text("HOME BRANCH", 130, 88);
      doc.text("DEPARTMENT", 240, 88);

      doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(8.5);
      doc.text(member.tier_name || member.membership_type || "Standard", 18, 98, {
        width: 105,
      });
      doc.text(
        member.branch_name || member.branch_code || "Main Library",
        130,
        98,
        { width: 105 }
      );
      doc.text(member.department || "General", 240, 98, { width: 82 });

      doc.fillColor("#475569").font("Helvetica").fontSize(7.5);
      doc.text("ISSUED DATE", 18, 118);
      doc.text("VALID UNTIL", 130, 118);
      doc.text("PUBLIC ID", 240, 118);

      doc.fillColor("#0F172A").font("Courier").fontSize(8);
      doc.text(issuedDate, 18, 128);
      doc.text(validUntil, 130, 128);
      doc.text((member.public_id || String(member.id)).slice(0, 14), 240, 128);

      // Standards-compliant Code 128B barcode inside crisp white quiet-zone plate
      const plateX = 18;
      const plateY = 144;
      const plateW = 304;
      const plateH = 38;
      doc
        .lineWidth(0.5)
        .strokeColor("#CBD5E1")
        .fillColor("#FFFFFF")
        .rect(plateX, plateY, plateW, plateH)
        .fillAndStroke();

      const maxDrawWidth = plateW - 24;
      const moduleWidth = Math.min(1.6, maxDrawWidth / encodedBarcode.totalModules);
      const barcodeDrawWidth = encodedBarcode.totalModules * moduleWidth;
      const startX = plateX + (plateW - barcodeDrawWidth) / 2;
      const barY = plateY + 5;
      const barHeight = 22;

      doc.fillColor("#0F172A");
      for (const bar of encodedBarcode.bars) {
        doc
          .rect(startX + bar.x * moduleWidth, barY, bar.width * moduleWidth, barHeight)
          .fill();
      }

      doc
        .fillColor("#0F172A")
        .font("Courier-Bold")
        .fontSize(7.5)
        .text(barcodeValue, plateX, plateY + 28, {
          width: plateW,
          align: "center",
        });

      doc
        .fillColor("#64748B")
        .font("Helvetica")
        .fontSize(6.5)
        .text(
          "Non-transferable institutional ID. Scan Code-128 barcode at circulation desk.",
          18,
          190,
          { width: 304, align: "center" }
        );
    }
  );

  return {
    buffer,
    filename: `library-card-${cardNumber}.pdf`,
    member,
    card,
  };
}

/**
 * Generates an A4 printable sheet of active patron ID cards (2 columns x 3 rows per page)
 * with scannable Code-128B barcodes.
 */
async function generateBatchCardsPdf(payload = {}) {
  const cardIds = Array.isArray(payload.card_ids)
    ? payload.card_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  const memberIds = Array.isArray(payload.member_ids)
    ? payload.member_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  let querySql = `
    SELECT
      mc.id AS card_id,
      mc.card_number,
      mc.barcode_value,
      mc.status AS card_status,
      mc.issued_at,
      mc.expires_at,
      m.id AS member_id,
      m.member_code,
      m.full_name,
      m.department,
      m.membership_type,
      mt.name AS tier_name,
      br.code AS branch_code
    FROM member_cards mc
    JOIN members m ON m.id = mc.member_id
    LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
    LEFT JOIN branches br ON br.id = m.home_branch_id
    WHERE m.deleted_at IS NULL
  `;
  const params = [];

  if (cardIds.length > 0) {
    querySql += ` AND mc.id IN (${cardIds.map(() => "?").join(", ")})`;
    params.push(...cardIds);
  } else if (memberIds.length > 0) {
    querySql += ` AND mc.status = 'ACTIVE' AND mc.member_id IN (${memberIds.map(() => "?").join(", ")})`;
    params.push(...memberIds);
  } else {
    querySql += " AND mc.status = 'ACTIVE'";
  }

  querySql += " ORDER BY mc.id DESC LIMIT 60";

  const [rows] = await db.query(querySql, params);
  if (rows.length === 0) {
    throw new AppError("No active member ID cards found to print", 404, {
      code: "NO_CARDS_FOUND",
    });
  }

  const [settingsRows] = await db.query(
    "SELECT library_name FROM settings LIMIT 1"
  );
  const libraryName = settingsRows[0]?.library_name || "Librarium Institutional Library";

  const buffer = await buildPdfBuffer(
    { size: "A4", margin: 28, info: { Title: "Patron ID Cards Sheet" } },
    (doc) => {
      const cardW = 258;
      const cardH = 164;
      const gapX = 20;
      const gapY = 20;
      const startX = 29;
      const startY = 36;

      rows.forEach((row, index) => {
        if (index > 0 && index % 6 === 0) {
          doc.addPage();
        }
        const slot = index % 6;
        const col = slot % 2;
        const rIdx = Math.floor(slot / 2);
        const x = startX + col * (cardW + gapX);
        const y = startY + rIdx * (cardH + gapY);

        doc
          .lineWidth(0.8)
          .strokeColor("#334155")
          .rect(x, y, cardW, cardH)
          .stroke();

        doc.rect(x, y, cardW, 24).fill("#0F172A");
        doc
          .fillColor("#F8FAFC")
          .font("Helvetica-Bold")
          .fontSize(9)
          .text(`LIBRARIUM · ${libraryName.slice(0, 26)}`, x + 10, y + 8, {
            width: cardW - 20,
          });

        doc
          .fillColor("#0F172A")
          .font("Helvetica-Bold")
          .fontSize(11)
          .text(row.full_name, x + 10, y + 32, { width: cardW - 20 });

        doc
          .fillColor("#1D4ED8")
          .font("Courier-Bold")
          .fontSize(8.5)
          .text(`${row.member_code || `LIB-${row.member_id}`} · ${row.card_number}`, x + 10, y + 48);

        doc
          .fillColor("#475569")
          .font("Helvetica")
          .fontSize(7.5)
          .text(
            `${row.tier_name || row.membership_type || "Standard"} · ${row.branch_code || "MAIN"} · Exp: ${formatDateYmd(row.expires_at)}`,
            x + 10,
            y + 64,
            { width: cardW - 20 }
          );

        const plateX = x + 10;
        const plateY = y + 84;
        const plateW = cardW - 20;
        const plateH = 56;
        doc
          .lineWidth(0.5)
          .strokeColor("#CBD5E1")
          .fillColor("#FFFFFF")
          .rect(plateX, plateY, plateW, plateH)
          .fillAndStroke();

        const encoded = encodeCode128B(row.barcode_value);
        const modW = Math.min(1.4, (plateW - 16) / encoded.totalModules);
        const drawW = encoded.totalModules * modW;
        const barStartX = plateX + (plateW - drawW) / 2;
        doc.fillColor("#0F172A");
        for (const bar of encoded.bars) {
          doc
            .rect(barStartX + bar.x * modW, plateY + 6, bar.width * modW, 30)
            .fill();
        }

        doc
          .fillColor("#0F172A")
          .font("Courier-Bold")
          .fontSize(8)
          .text(row.barcode_value, plateX, plateY + 41, {
            width: plateW,
            align: "center",
          });
      });
    }
  );

  return {
    buffer,
    filename: `patron-id-cards-sheet-${new Date().toISOString().slice(0, 10)}.pdf`,
    count: rows.length,
  };
}

async function generateClearanceCertificatePdf(identifier, actor = {}) {
  const member = await findMemberByIdentifier(identifier);
  const obligations = await getMemberObligations(member.id);

  if (obligations.active_loans > 0 || obligations.unpaid_fines_count > 0 || obligations.unpaid_paise > 0) {
    const unpaidRupees = (obligations.unpaid_paise / 100).toFixed(2);
    return {
      cleared: false,
      obligations: {
        ...obligations,
        unpaid_amount_rupees: Number(unpaidRupees),
      },
      message: `Clearance denied: patron has ${obligations.active_loans} active loan(s) and ${obligations.unpaid_fines_count} unpaid fine(s) totaling Rs. ${unpaidRupees}.`,
    };
  }

  const [settingsRows] = await db.query(
    "SELECT library_name, library_email, library_phone, library_address FROM settings LIMIT 1"
  );
  const settings = settingsRows[0] || {};
  const libraryName = settings.library_name || "Librarium Institutional Library";
  const code = member.member_code || `LIB-${member.id}`;
  const todayStr = new Date().toISOString().slice(0, 10);
  const certRef = `CLR-${code}-${todayStr.replace(/-/g, "")}`;

  const buffer = await buildPdfBuffer(
    { size: "A4", margin: 48, info: { Title: `No Dues Certificate - ${code}` } },
    (doc) => {
      // Institutional Border
      doc
        .lineWidth(1.5)
        .strokeColor("#0F172A")
        .rect(32, 32, 531, 778)
        .stroke();

      doc
        .lineWidth(0.5)
        .strokeColor("#CBD5E1")
        .rect(38, 38, 519, 766)
        .stroke();

      // Header
      doc
        .fillColor("#0F172A")
        .font("Helvetica-Bold")
        .fontSize(18)
        .text(libraryName.toUpperCase(), 48, 62, { align: "center" });

      if (settings.library_address || settings.library_email) {
        doc
          .fillColor("#475569")
          .font("Helvetica")
          .fontSize(9)
          .text(
            [settings.library_address, settings.library_email, settings.library_phone]
              .filter(Boolean)
              .join("  |  "),
            48,
            86,
            { align: "center" }
          );
      }

      doc
        .moveTo(64, 110)
        .lineTo(531, 110)
        .lineWidth(1)
        .strokeColor("#0F172A")
        .stroke();

      // Certificate Title
      doc
        .fillColor("#0F172A")
        .font("Helvetica-Bold")
        .fontSize(15)
        .text("NO DUES / LIBRARY CLEARANCE CERTIFICATE", 48, 134, {
          align: "center",
        });

      doc
        .fillColor("#475569")
        .font("Courier")
        .fontSize(9.5)
        .text(`Certificate Ref: ${certRef}    |    Issued Date: ${todayStr}`, 48, 160, {
          align: "center",
        });

      // Body Statement
      doc
        .fillColor("#1E293B")
        .font("Helvetica")
        .fontSize(11)
        .text(
          `This is to officially certify that the library patron identified below has returned all borrowed library materials, holds zero overdue or active loans, and has zero outstanding library fines or fees as of ${todayStr}.`,
          64,
          202,
          { width: 467, lineGap: 4 }
        );

      // Patron Details Table
      const tableTop = 272;
      const rows = [
        ["Patron Full Name", member.full_name],
        ["Member Code", code],
        ["Public ID", member.public_id || String(member.id)],
        ["Email Address", member.email],
        ["Department", member.department || "General"],
        ["Membership Tier", member.tier_name || member.membership_type || "Standard"],
        ["Home Branch", member.branch_name || member.branch_code || "Main Library"],
        ["Membership Status", member.status || "ACTIVE"],
        ["Active Borrowings", "0"],
        ["Outstanding Fines", "Rs. 0.00 (0 unpaid items)"],
      ];

      rows.forEach(([label, value], idx) => {
        const y = tableTop + idx * 28;
        doc
          .fillColor(idx % 2 === 0 ? "#F8FAFC" : "#FFFFFF")
          .rect(64, y, 467, 28)
          .fill();
        doc
          .lineWidth(0.5)
          .strokeColor("#CBD5E1")
          .rect(64, y, 467, 28)
          .stroke();

        doc
          .fillColor("#475569")
          .font("Helvetica-Bold")
          .fontSize(9.5)
          .text(label, 76, y + 9, { width: 170 });

        doc
          .fillColor("#0F172A")
          .font(idx === 1 || idx === 2 ? "Courier-Bold" : "Helvetica")
          .fontSize(9.5)
          .text(String(value), 255, y + 9, { width: 265 });
      });

      // Clearance Seal & Signature
      const sigY = 620;
      doc
        .lineWidth(1)
        .strokeColor("#15803D")
        .rect(64, sigY, 175, 58)
        .stroke();
      doc
        .fillColor("#15803D")
        .font("Helvetica-Bold")
        .fontSize(11)
        .text("CLEARED — NO DUES", 64, sigY + 16, { width: 175, align: "center" });
      doc
        .font("Courier")
        .fontSize(8)
        .text(todayStr, 64, sigY + 34, { width: 175, align: "center" });

      doc
        .moveTo(350, sigY + 38)
        .lineTo(525, sigY + 38)
        .lineWidth(0.8)
        .strokeColor("#334155")
        .stroke();
      doc
        .fillColor("#334155")
        .font("Helvetica-Bold")
        .fontSize(9)
        .text("Authorized Library Signatory", 350, sigY + 44, {
          width: 175,
          align: "center",
        });

      doc
        .fillColor("#64748B")
        .font("Helvetica")
        .fontSize(8)
        .text(
          "Generated electronically by Librarium Library Management System.",
          48,
          760,
          { align: "center" }
        );
    }
  );

  try {
    await recordAudit({
      actorUserId: actor.userId ?? null,
      actorRole: actor.role ?? null,
      action: "CLEARANCE_CERTIFICATE_ISSUED",
      entityType: "members",
      entityId: String(member.id),
      after: { certRef, member_code: code, issued_date: todayStr },
      ipAddress: actor.ipAddress ?? null,
      requestId: actor.requestId ?? null,
    });
  } catch {
    // Non-blocking audit log on read-only PDF export
  }

  return {
    cleared: true,
    buffer,
    filename: `clearance-certificate-${code}.pdf`,
    member,
  };
}

/**
 * Bulk validates and optionally imports patron cohorts from JSON rows or CSV text.
 */
async function bulkImportMembers(payload = {}, actor = {}) {
  const dryRun =
    payload.dryRun === true ||
    payload.dryRun === "true" ||
    payload.dryRun === "1" ||
    payload.dryRun === 1;
  const skipErrors =
    payload.skipErrors === true ||
    payload.skipErrors === "true" ||
    payload.skipErrors === "1" ||
    payload.skipErrors === 1;

  const rawRows = Array.isArray(payload.rows)
    ? payload.rows
    : parseCsvText(payload.csv);

  if (!rawRows.length) {
    throw new AppError("No rows provided for bulk member import", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const [existingEmailsRows] = await db.query(
    "SELECT email FROM members WHERE deleted_at IS NULL"
  );
  const existingEmails = new Set(
    existingEmailsRows.map((r) => String(r.email || "").trim().toLowerCase())
  );

  const [tierRows] = await db.query("SELECT id, code, name FROM membership_tiers");
  const [branchRows] = await db.query("SELECT id, code FROM branches");
  const branchIdSet = new Set(branchRows.map((b) => Number(b.id)));
  const defaultTier =
    tierRows.find((t) => ["STUDENT", "STANDARD"].includes(String(t.code).toUpperCase())) ||
    tierRows[0] ||
    null;

  const batchEmails = new Set();
  const validRows = [];
  const errors = [];
  const defaultJoinDate = new Date().toISOString().slice(0, 10);

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 1;
    const rowErrors = [];

    const fullName =
      typeof (rawRow?.full_name ?? rawRow?.name) === "string"
        ? String(rawRow.full_name ?? rawRow.name).trim()
        : "";
    if (!fullName) {
      rowErrors.push("full_name is required");
    }

    const email =
      typeof rawRow?.email === "string" ? rawRow.email.trim().toLowerCase() : "";
    if (!email || !EMAIL_REGEX.test(email)) {
      rowErrors.push("valid email is required");
    } else if (existingEmails.has(email)) {
      rowErrors.push(`Duplicate email "${email}" already exists`);
    } else if (batchEmails.has(email)) {
      rowErrors.push(`Duplicate email "${email}" within import batch`);
    } else {
      batchEmails.add(email);
    }

    let resolvedTier = defaultTier;
    if (rawRow?.tier_id) {
      const match = tierRows.find((t) => Number(t.id) === Number(rawRow.tier_id));
      if (!match) rowErrors.push(`Unknown tier_id "${rawRow.tier_id}"`);
      else resolvedTier = match;
    } else if (rawRow?.tier_code || rawRow?.membership_type) {
      const key = String(rawRow.tier_code || rawRow.membership_type).trim().toLowerCase();
      const match = tierRows.find(
        (t) =>
          String(t.code).toLowerCase() === key ||
          String(t.name).toLowerCase() === key
      );
      if (match) resolvedTier = match;
    }

    if (!resolvedTier) {
      rowErrors.push("No matching membership tier configured");
    }

    const homeBranchId = rawRow?.home_branch_id ? Number(rawRow.home_branch_id) : 1;
    if (
      !Number.isInteger(homeBranchId) ||
      homeBranchId <= 0 ||
      (branchIdSet.size > 0 && !branchIdSet.has(homeBranchId))
    ) {
      rowErrors.push(`Invalid home_branch_id "${rawRow?.home_branch_id}"`);
    }

    const status = rawRow?.status
      ? String(rawRow.status).trim().toUpperCase()
      : "ACTIVE";
    if (!ALLOWED_MEMBER_STATUSES.has(status)) {
      rowErrors.push(`Invalid status "${status}"`);
    }

    const joinDate = normalizeOptionalString(rawRow?.join_date) || defaultJoinDate;
    let expiryDate = normalizeOptionalString(rawRow?.expiry_date);
    if (!expiryDate) {
      const exp = new Date(`${joinDate}T00:00:00.000Z`);
      if (!Number.isNaN(exp.getTime())) {
        exp.setUTCFullYear(exp.getUTCFullYear() + 1);
        expiryDate = exp.toISOString().slice(0, 10);
      }
    }

    if (rowErrors.length > 0) {
      errors.push({
        row: rowNumber,
        email: email || null,
        errors: rowErrors,
      });
    } else {
      validRows.push({
        row: rowNumber,
        full_name: fullName,
        email,
        phone: normalizeOptionalString(rawRow?.phone),
        department: normalizeOptionalString(rawRow?.department),
        address: normalizeOptionalString(rawRow?.address),
        tier_id: resolvedTier.id,
        membership_type:
          normalizeOptionalString(rawRow?.membership_type) ||
          resolvedTier.name ||
          resolvedTier.code,
        home_branch_id: homeBranchId,
        join_date: joinDate,
        expiry_date: expiryDate,
        status,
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
    throw new AppError("Bulk member import validation failed", 400, {
      code: "IMPORT_VALIDATION_FAILED",
      details: errors,
    });
  }

  if (validRows.length === 0) {
    throw new AppError("No valid member rows to import", 400, {
      code: "IMPORT_VALIDATION_FAILED",
      details: errors,
    });
  }

  return db.withTransaction(async (conn) => {
    const year = new Date().getUTCFullYear();
    const [[maxRow]] = await conn.query(
      "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM members"
    );
    let seq = Number(maxRow?.next_id || 1);
    const imported = [];

    for (const item of validRows) {
      const publicId = generateUlid();
      let memberCode = `LIB-${year}-${String(seq).padStart(5, "0")}`;
      seq += 1;

      const [dupCode] = await conn.query(
        "SELECT id FROM members WHERE member_code = ?",
        [memberCode]
      );
      if (dupCode.length) {
        memberCode = `LIB-${year}-${crypto.randomInt(10000, 99999)}`;
      }

      const [insertRes] = await conn.query(
        `
        INSERT INTO members (
          public_id,
          member_code,
          home_branch_id,
          tier_id,
          full_name,
          email,
          phone,
          department,
          address,
          membership_type,
          join_date,
          expiry_date,
          status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          publicId,
          memberCode,
          item.home_branch_id,
          item.tier_id,
          item.full_name,
          item.email,
          item.phone,
          item.department,
          item.address,
          item.membership_type,
          item.join_date,
          item.expiry_date,
          item.status,
        ]
      );

      imported.push({
        id: insertRes.insertId,
        public_id: publicId,
        member_code: memberCode,
        full_name: item.full_name,
        email: item.email,
      });
    }

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "MEMBERS_BULK_IMPORTED",
        entityType: "members",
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

module.exports = {
  generateUlid,
  listMembershipTiers,
  createMembershipTier,
  updateMembershipTier,
  listMembers,
  getMemberDetails,
  createMember,
  updateMember,
  deleteMember,
  setMemberBlock,
  listMemberCardsRegistry,
  listMemberCards,
  issueMemberCard,
  revokeMemberCard,
  scanMemberCard,
  generateMemberCardPdf,
  generateBatchCardsPdf,
  generateClearanceCertificatePdf,
  bulkImportMembers,
};
