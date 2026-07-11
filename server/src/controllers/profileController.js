const db = require("../config/db");

// Get logged-in user's profile
exports.getProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const [rows] = await db.query(
      `SELECT
        id,
        full_name,
        email,
        phone,
        role
      FROM users
      WHERE id = ?`,
      [userId],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    res.json(rows[0]);
  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Server Error",
    });
  }
};

// Update logged-in user's profile
exports.updateProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const { full_name, phone } = req.body;

    await db.query(
      `UPDATE users
       SET full_name = ?, phone = ?
       WHERE id = ?`,
      [full_name, phone, userId],
    );

    res.json({
      success: true,
      message: "Profile Updated Successfully",
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Server Error",
    });
  }
};
