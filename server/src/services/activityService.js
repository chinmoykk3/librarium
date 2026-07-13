const db = require("../config/db");

// ==========================
// Get all activities
// ==========================
exports.getActivities = async () => {
  const [rows] = await db.query(`
    SELECT *
    FROM activities
    ORDER BY created_at DESC
    LIMIT 20
  `);

  return rows;
};

// ==========================
// Add activity
// ==========================
exports.addActivity = async (activity) => {
  const { title, message, type } = activity;

  const [result] = await db.query(
    `
      INSERT INTO activities(title, message, type)
      VALUES (?, ?, ?)
    `,
    [title, message, type],
  );

  return result;
};

// ==========================
// Delete all activities
// ==========================
exports.clearActivities = async () => {
  await db.query(`
    DELETE FROM activities
  `);
};
