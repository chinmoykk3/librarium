const crypto = require("crypto");
const db = require("../config/db");

const STAFF_ROLES = new Set(["ADMIN", "SUPER_ADMIN", "LIBRARIAN", "ASSISTANT"]);
const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function isStaffRole(role) {
  return STAFF_ROLES.has(String(role || "").trim().toUpperCase());
}

function generateUlid(nowMs = Date.now()) {
  let time = Math.max(0, Math.floor(nowMs));
  let timeChars = "";
  for (let i = 0; i < 10; i += 1) {
    timeChars = CROCKFORD_BASE32[time % 32] + timeChars;
    time = Math.floor(time / 32);
  }
  const randomBytes = crypto.randomBytes(10);
  let randChars = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of randomBytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      randChars += CROCKFORD_BASE32[(buffer >>> bits) & 31];
    }
  }
  return (timeChars + randChars).slice(0, 26);
}

/**
 * Resolves the patron `members` record for an authenticated user (by `user_id` or `email`).
 * Links `user_id` automatically when matched by email, and optionally auto-creates
 * an active Student/Faculty patron record for self-service holds, space bookings, and event RSVPs.
 */
async function resolveMemberForUser(user, { autoCreate = true, executor = db } = {}) {
  const userId = Number(user?.id);
  if (!userId) return null;

  let userEmail = typeof user?.email === "string" ? user.email.trim().toLowerCase() : null;
  let fullName = typeof user?.full_name === "string" && user.full_name.trim() ? user.full_name.trim() : null;
  let phone = typeof user?.phone === "string" && user.phone.trim() ? user.phone.trim() : null;
  let roleUpper = String(user?.role || "STUDENT").trim().toUpperCase();

  if (!userEmail || !fullName) {
    const [uRows] = await executor.query(
      "SELECT id, full_name, email, phone, role FROM users WHERE id = ? LIMIT 1",
      [userId]
    );
    if (uRows.length > 0) {
      userEmail = userEmail || (uRows[0].email ? String(uRows[0].email).trim().toLowerCase() : null);
      fullName = fullName || uRows[0].full_name || "Library Patron";
      phone = phone || uRows[0].phone || null;
      roleUpper = String(uRows[0].role || roleUpper).trim().toUpperCase();
    }
  }

  const [byUser] = await executor.query(
    `
    SELECT id, member_code, full_name, email, membership_type, status, user_id
    FROM members
    WHERE user_id = ? AND deleted_at IS NULL
    LIMIT 1
    `,
    [userId]
  );
  if (byUser.length > 0) {
    return byUser[0];
  }

  if (userEmail) {
    const [byEmail] = await executor.query(
      `
      SELECT id, member_code, full_name, email, membership_type, status, user_id
      FROM members
      WHERE LOWER(email) = ? AND deleted_at IS NULL
      LIMIT 1
      `,
      [userEmail]
    );
    if (byEmail.length > 0) {
      const existing = byEmail[0];
      if (!existing.user_id) {
        await executor.query("UPDATE members SET user_id = ? WHERE id = ?", [userId, existing.id]);
        existing.user_id = userId;
      }
      return existing;
    }
  }

  if (!autoCreate) {
    return null;
  }

  const tierCode = roleUpper === "FACULTY" ? "FACULTY" : "STUDENT";
  const membershipType = roleUpper === "FACULTY" ? "Faculty" : "Student";
  const [tierRows] = await executor.query(
    "SELECT id FROM membership_tiers WHERE code = ? LIMIT 1",
    [tierCode]
  );
  const tierId = tierRows[0]?.id ?? null;

  const year = new Date().getUTCFullYear();
  const suffix = String(userId).padStart(5, "0");
  let memberCode = `LIB-${year}-${suffix}`;
  const [dup] = await executor.query(
    "SELECT id FROM members WHERE member_code = ? LIMIT 1",
    [memberCode]
  );
  if (dup.length > 0) {
    memberCode = `LIB-${year}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  }

  const publicId = generateUlid();
  const [ins] = await executor.query(
    `
    INSERT INTO members (
      public_id, user_id, member_code, full_name, email, phone,
      membership_type, tier_id, home_branch_id, status, join_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE', CURDATE())
    `,
    [
      publicId,
      userId,
      memberCode,
      fullName || "Library Patron",
      userEmail,
      phone,
      membershipType,
      tierId,
    ]
  );

  return {
    id: ins.insertId,
    member_code: memberCode,
    full_name: fullName || "Library Patron",
    email: userEmail,
    membership_type: membershipType,
    status: "ACTIVE",
    user_id: userId,
  };
}

module.exports = {
  isStaffRole,
  resolveMemberForUser,
};
