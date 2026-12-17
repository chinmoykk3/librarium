const db = require("../config/db");

// Get Settings
exports.getSettings = async (req, res, next) => {
  try {
    const [rows] = await db.query("SELECT * FROM settings LIMIT 1");

    if (rows.length === 0) {
      return res.status(404).json({
        message: "Settings not found",
      });
    }

    return res.json(rows[0]);
  } catch (err) {
    return next(err);
  }
};

// Update Settings
exports.updateSettings = async (req, res, next) => {
  try {
    const {
      library_name,
      library_email,
      library_phone,
      library_address,
      borrow_days,
      fine_per_day,
      max_books,
    } = req.body;

    await db.query(
      `
      UPDATE settings
      SET
        library_name=?,
        library_email=?,
        library_phone=?,
        library_address=?,
        borrow_days=?,
        fine_per_day=?,
        max_books=?
      WHERE id=1
      `,
      [
        library_name,
        library_email ?? "",
        library_phone ?? "",
        library_address ?? "",
        borrow_days,
        fine_per_day,
        max_books,
      ]
    );

    return res.json({
      success: true,
      message: "Settings Updated Successfully",
    });
  } catch (err) {
    return next(err);
  }
};
