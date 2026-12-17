const db = require("../config/db");
const activityService = require("../services/activityService");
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
    membership_type: normalizeOptionalString(body.membership_type),
    join_date: normalizeOptionalString(body.join_date),
  };
};

// =====================================
// Get All Members
// =====================================
exports.getMembers = async (req, res) => {
  try {
    const [members] = await db.query("SELECT * FROM members ORDER BY id DESC");

    res.json(members);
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

    if (member.length === 0) {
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
      membership_type,
      join_date,
    } = validateMemberPayload(req.body);

    const effectiveJoinDate =
      join_date || new Date().toISOString().slice(0, 10);

    const [result] = await db.query(
      `
      INSERT INTO members
      (
        full_name,
        email,
        phone,
        address,
        membership_type,
        join_date
      )
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [full_name, email, phone, address, membership_type, effectiveJoinDate],
    );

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
      id: result?.insertId,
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
      membership_type,
      join_date,
    } = validateMemberPayload(req.body);

    const [result] = await db.query(
      `
      UPDATE members SET
      full_name=?,
      email=?,
      phone=?,
      address=?,
      membership_type=?,
      join_date=COALESCE(?, join_date)
      WHERE id=?
      `,
      [full_name, email, phone, address, membership_type, join_date, id],
    );

    if (result?.affectedRows === 0) {
      return res.status(404).json({
        message: "Member not found",
      });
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
        COUNT(CASE WHEN status = 'Issued' THEN 1 END) AS activeLoans,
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
