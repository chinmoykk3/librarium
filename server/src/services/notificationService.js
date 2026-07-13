const db = require("../config/db");

// Get all notifications
exports.getNotifications = async () => {
  const [rows] = await db.query(
    `SELECT * FROM notifications
     ORDER BY created_at DESC`,
  );

  return rows;
};

// Add notification
exports.addNotification = async (notification) => {
  const { title, message, type } = notification;

  const [result] = await db.query(
    `INSERT INTO notifications(title,message,type)
     VALUES(?,?,?)`,
    [title, message, type],
  );

  return result;
};

// Mark one notification as read
exports.markRead = async (id) => {
  await db.query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id=?`,
    [id],
  );
};

// Mark all as read
exports.markAllRead = async () => {
  await db.query(
    `UPDATE notifications
     SET is_read = TRUE`,
  );
};

// Delete one notification
exports.deleteNotification = async (id) => {
  await db.query(
    `DELETE FROM notifications
     WHERE id=?`,
    [id],
  );
};

// Clear all notifications
exports.clearNotifications = async () => {
  await db.query(`DELETE FROM notifications`);
};
