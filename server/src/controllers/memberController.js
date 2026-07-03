const db = require("../config/db");

// ===============================
// Get All Members
// ===============================
exports.getMembers = async (req, res) => {
  try {
    const [members] = await db.query(
      "SELECT * FROM members ORDER BY id DESC"
    );

    res.json(members);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to fetch members",
    });
  }
};

// ===============================
// Get Single Member
// ===============================
exports.getMember = async (req, res) => {
  try {
    const { id } = req.params;

    const [member] = await db.query(
      "SELECT * FROM members WHERE id=?",
      [id]
    );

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

// ===============================
// Add Member
// ===============================
exports.addMember = async (req, res) => {
  try {
    const {
      full_name,
      email,
      phone,
      address,
      membership_type,
      join_date,
    } = req.body;

    await db.query(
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
      VALUES (?,?,?,?,?,?)
      `,
      [
        full_name,
        email,
        phone,
        address,
        membership_type,
        join_date,
      ]
    );

    res.json({
      success: true,
      message: "Member Added Successfully",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to add member",
    });
  }
};

// ===============================
// Update Member
// ===============================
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
    } = req.body;

    await db.query(
      `
      UPDATE members
      SET
        full_name=?,
        email=?,
        phone=?,
        address=?,
        membership_type=?,
        join_date=?
      WHERE id=?
      `,
      [
        full_name,
        email,
        phone,
        address,
        membership_type,
        join_date,
        id,
      ]
    );

    res.json({
      success: true,
      message: "Member Updated Successfully",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to update member",
    });
  }
};

// ===============================
// Delete Member
// ===============================
exports.deleteMember = async (req, res) => {
  try {
    const { id } = req.params;

    await db.query(
      "DELETE FROM members WHERE id=?",
      [id]
    );

    res.json({
      success: true,
      message: "Member Deleted Successfully",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Failed to delete member",
    });
  }
};