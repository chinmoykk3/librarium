const db = require("../config/db");
const activityService = require("../services/activityService");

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
    const { full_name, email, phone, address, membership_type, join_date } =
      req.body;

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
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [full_name, email, phone, address, membership_type, join_date],
    );

    // Activity
    await activityService.addActivity({
      title: "New Member",
      message: `${full_name} joined the library.`,
      type: "member",
    });

    res.json({
      message: "Member Added Successfully",
    });
  } catch (err) {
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

    const { full_name, email, phone, address, membership_type, join_date } =
      req.body;

    await db.query(
      `
      UPDATE members SET
      full_name=?,
      email=?,
      phone=?,
      address=?,
      membership_type=?,
      join_date=?
      WHERE id=?
      `,
      [full_name, email, phone, address, membership_type, join_date, id],
    );

    // Activity
    await activityService.addActivity({
      title: "Member Updated",
      message: `${full_name}'s profile was updated.`,
      type: "member",
    });

    res.json({
      message: "Member Updated",
    });
  } catch (err) {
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

    // Get member name before deleting
    const [member] = await db.query(
      "SELECT full_name FROM members WHERE id=?",
      [id],
    );

    if (member.length === 0) {
      return res.status(404).json({
        message: "Member not found",
      });
    }

    const full_name = member[0].full_name;

    await db.query("DELETE FROM members WHERE id=?", [id]);

    // Activity
    await activityService.addActivity({
      title: "Member Deleted",
      message: `${full_name} was removed from the library.`,
      type: "member",
    });

    res.json({
      message: "Member Deleted",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Delete Failed",
    });
  }
};
