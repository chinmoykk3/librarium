const db = require("../config/db");
const activityService = require("../services/activityService");
const { recordAudit } = require("../services/auditService");
const { generateUlid } = require("../modules/members/members.service");
const { AppError } = require("../middleware/errorHandler");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeOptionalString = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
};

const validateMemberPayload = (body) => {
  const full_name =
    typeof body?.full_name === "string" ? body.full_name.trim() : "";
  if (!full_name) {
    throw new AppError("Member full name is required", 400);
  }

  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || !EMAIL_REGEX.test(email)) {
    throw new AppError("A valid email address is required", 400);
  }

  return {
    full_name,
    email,
    phone: normalizeOptionalString(body.phone),
    address: normalizeOptionalString(body.address),
    department: normalizeOptionalString(body.department),
    membership_type: normalizeOptionalString(body.membership_type),
    join_date: normalizeOptionalString(body.join_date),
    expiry_date: normalizeOptionalString(body.expiry_date),
    tier_id: body.tier_id ? Number(body.tier_id) : null,
    home_branch_id: body.home_branch_id ? Number(body.home_branch_id) : 1,
    status: normalizeOptionalString(body.status)?.toUpperCase() || "ACTIVE",
  };
};

async function resolveLegacyTierId(conn, tierId, membershipType) {
  if (tierId && Number.isInteger(tierId) && tierId > 0) {
    const [rows] = await conn.query(
      "SELECT id, name FROM membership_tiers WHERE id = ?",
      [tierId],
    );
    if (rows.length) return rows[0];
  }

  if (membershipType) {
    const [rows] = await conn.query(
      "SELECT id, name FROM membership_tiers WHERE UPPER(code) = UPPER(?) OR LOWER(name) = LOWER(?) LIMIT 1",
      [membershipType, membershipType],
    );
    if (rows.length) return rows[0];
  }

  const [fallback] = await conn.query(
    "SELECT id, name FROM membership_tiers ORDER BY id ASC LIMIT 1",
  );
  return fallback[0] || { id: 1, name: membershipType || "Student" };
}

async function generateLegacyMemberCode(conn) {
  const year = new Date().getUTCFullYear();
  const [[row]] = await conn.query(
    "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM members",
  );
  const seq = Number(row?.next_id || 1);
  return `LIB-${year}-${String(seq).padStart(5, "0")}`;
}

// =====================================
// Get All Members
// =====================================
exports.getMembers = async (req, res) => {
  try {
    const [members] = await db.query("SELECT * FROM members ORDER BY id DESC");

    res.json(members.filter((m) => !m.deleted_at));
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to fetch members",
    });
  }
};

// =====================================
// Get Single Member
// =====================================
exports.getMember = async (req, res) => {
  try {
    const { id } = req.params;

    const [member] = await db.query("SELECT * FROM members WHERE id=?", [id]);

    if (member.length === 0 || member[0].deleted_at) {
      return res.status(404).json({
        message: "Member not found",
      });
    }

    res.json(member[0]);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to fetch member",
    });
  }
};

// =====================================
// Add Member
// =====================================
exports.addMember = async (req, res) => {
  try {
    const {
      full_name,
      email,
      phone,
      address,
      department,
      membership_type,
      join_date,
      expiry_date,
      tier_id,
      home_branch_id,
      status,
    } = validateMemberPayload(req.body);

    const effectiveJoinDate =
      join_date || new Date().toISOString().slice(0, 10);

    let effectiveExpiryDate = expiry_date;
    if (!effectiveExpiryDate) {
      const exp = new Date(`${effectiveJoinDate}T00:00:00.000Z`);
      if (!Number.isNaN(exp.getTime())) {
        exp.setUTCFullYear(exp.getUTCFullYear() + 1);
        effectiveExpiryDate = exp.toISOString().slice(0, 10);
      }
    }

    const publicId = generateUlid();

    const created = await db.withTransaction(async (conn) => {
      const resolvedTier = await resolveLegacyTierId(
        conn,
        tier_id,
        membership_type,
      );
      const effectiveMembershipType =
        membership_type || resolvedTier.name || "Student";
      const memberCode = await generateLegacyMemberCode(conn);

      const [result] = await conn.query(
        `
        INSERT INTO members
        (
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
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          publicId,
          memberCode,
          home_branch_id,
          resolvedTier.id,
          full_name,
          email,
          phone,
          department,
          address,
          effectiveMembershipType,
          effectiveJoinDate,
          effectiveExpiryDate,
          status,
        ],
      );

      const memberId = result?.insertId;

      try {
        await recordAudit(
          {
            actorUserId: req.user?.id ?? null,
            actorRole: req.user?.role ?? null,
            action: "MEMBER_CREATED",
            entityType: "members",
            entityId: String(memberId),
            after: {
              id: memberId,
              public_id: publicId,
              member_code: memberCode,
              tier_id: resolvedTier.id,
              home_branch_id,
              full_name,
              email,
              membership_type: effectiveMembershipType,
            },
            ipAddress: req.ip ?? null,
            requestId: req.id ?? null,
          },
          conn,
        );
      } catch (auditErr) {
        console.error(auditErr);
      }

      return {
        id: memberId,
        public_id: publicId,
        member_code: memberCode,
      };
    });

    try {
      await activityService.addActivity({
        title: "New Member",
        message: `${full_name} joined the library.`,
        type: "member",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

    res.status(201).json({
      message: "Member Added Successfully",
      id: created.id,
      public_id: created.public_id,
      member_code: created.member_code,
    });
  } catch (err) {
    if (err instanceof AppError || Number.isInteger(err?.statusCode)) {
      return res.status(err.statusCode).json({ message: err.message });
    }

    if (err?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "A member with this email already exists",
      });
    }

    console.error(err);

    res.status(500).json({
      message: "Failed to add member",
    });
  }
};

// =====================================
// Update Member
// =====================================
exports.updateMember = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      full_name,
      email,
      phone,
      address,
      department,
      membership_type,
      join_date,
      expiry_date,
      tier_id,
      home_branch_id,
      status,
    } = validateMemberPayload(req.body);

    const [existingRows] = await db.query(
      "SELECT * FROM members WHERE id = ?",
      [id],
    );
    if (!existingRows.length || existingRows[0].deleted_at) {
      return res.status(404).json({
        message: "Member not found",
      });
    }
    const existing = existingRows[0];

    const resolvedTier =
      tier_id || membership_type
        ? await resolveLegacyTierId(db, tier_id, membership_type)
        : { id: existing.tier_id, name: existing.membership_type };

    const [result] = await db.query(
      `
      UPDATE members SET
      full_name=?,
      email=?,
      phone=?,
      address=?,
      department=COALESCE(?, department),
      membership_type=?,
      tier_id=COALESCE(?, tier_id),
      home_branch_id=COALESCE(?, home_branch_id),
      join_date=COALESCE(?, join_date),
      expiry_date=COALESCE(?, expiry_date),
      status=COALESCE(?, status)
      WHERE id=?
      `,
      [
        full_name,
        email,
        phone,
        address,
        department,
        membership_type || existing.membership_type,
        resolvedTier?.id ?? existing.tier_id,
        req.body?.home_branch_id ? home_branch_id : existing.home_branch_id,
        join_date,
        expiry_date,
        req.body?.status ? status : existing.status,
        id,
      ],
    );

    if (result?.affectedRows === 0) {
      return res.status(404).json({
        message: "Member not found",
      });
    }

    try {
      await recordAudit({
        actorUserId: req.user?.id ?? null,
        actorRole: req.user?.role ?? null,
        action: "MEMBER_UPDATED",
        entityType: "members",
        entityId: String(id),
        before: existing,
        after: {
          id: Number(id),
          full_name,
          email,
          phone,
          address,
          membership_type,
          tier_id: resolvedTier?.id ?? existing.tier_id,
        },
        ipAddress: req.ip ?? null,
        requestId: req.id ?? null,
      });
    } catch (auditErr) {
      console.error(auditErr);
    }

    try {
      await activityService.addActivity({
        title: "Member Updated",
        message: `${full_name}'s profile was updated.`,
        type: "member",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

    res.json({
      message: "Member Updated",
    });
  } catch (err) {
    if (err instanceof AppError || Number.isInteger(err?.statusCode)) {
      return res.status(err.statusCode).json({ message: err.message });
    }

    if (err?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "A member with this email already exists",
      });
    }

    console.error(err);

    res.status(500).json({
      message: "Update Failed",
    });
  }
};

// =====================================
// Delete Member
// =====================================
exports.deleteMember = async (req, res) => {
  try {
    const { id } = req.params;

    const [member] = await db.query(
      "SELECT id, full_name FROM members WHERE id=?",
      [id],
    );

    if (member.length === 0) {
      return res.status(404).json({
        message: "Member not found",
      });
    }

    // Block deletion if member has active borrowings or unpaid fines
    const [[borrowStatus]] = await db.query(
      `
      SELECT
        COUNT(CASE WHEN status IN ('Issued', 'ISSUED', 'OVERDUE') THEN 1 END) AS activeLoans,
        COUNT(CASE WHEN fine > 0 AND COALESCE(fine_paid, 0) = 0 THEN 1 END) AS unpaidFines
      FROM borrowings
      WHERE member_id = ?
      `,
      [id],
    );

    if (Number(borrowStatus?.activeLoans || 0) > 0) {
      return res.status(400).json({
        message: "Cannot delete member with active issued borrowings.",
      });
    }

    if (Number(borrowStatus?.unpaidFines || 0) > 0) {
      return res.status(400).json({
        message: "Cannot delete member with unpaid fines.",
      });
    }

    const full_name = member[0].full_name;

    await db.query("DELETE FROM members WHERE id=?", [id]);

    try {
      await recordAudit({
        actorUserId: req.user?.id ?? null,
        actorRole: req.user?.role ?? null,
        action: "MEMBER_DELETED",
        entityType: "members",
        entityId: String(id),
        before: member[0],
        after: { deleted: true },
        ipAddress: req.ip ?? null,
        requestId: req.id ?? null,
      });
    } catch {
      // Non-blocking audit log
    }

    try {
      await activityService.addActivity({
        title: "Member Deleted",
        message: `${full_name} was removed from the library.`,
        type: "member",
      });
    } catch (activityErr) {
      console.error(activityErr);
    }

    res.json({
      message: "Member Deleted",
    });
  } catch (err) {
    if (err?.code === "ER_ROW_IS_REFERENCED_2" || err?.errno === 1451) {
      return res.status(400).json({
        message: "Cannot delete member because they have borrowing history.",
      });
    }

    console.error(err);

    res.status(500).json({
      message: "Delete Failed",
    });
  }
};
