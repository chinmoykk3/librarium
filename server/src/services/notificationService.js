const db = require("../config/db");

function isMissingColumnError(err) {
  return Boolean(err && err.code === "ER_BAD_FIELD_ERROR");
}

/**
 * Fetch notifications visible to a user (their own notifications + legacy unscoped rows).
 */
exports.getNotifications = async (userId = null) => {
  if (userId !== null && userId !== undefined) {
    try {
      const [rows] = await db.query(
        `SELECT * FROM notifications
         WHERE user_id = ? OR user_id IS NULL
         ORDER BY created_at DESC`,
        [userId]
      );
      return rows;
    } catch (err) {
      if (!isMissingColumnError(err)) throw err;
    }
  }

  const [rows] = await db.query(
    `SELECT * FROM notifications
     ORDER BY created_at DESC`
  );
  return rows;
};

/**
 * Add a notification (optionally scoped to user_id).
 */
exports.addNotification = async (notification = {}) => {
  const { title, message, type = "info", user_id = null } = notification;

  try {
    const [result] = await db.query(
      `INSERT INTO notifications (title, message, type, user_id)
       VALUES (?, ?, ?, ?)`,
      [title, message, type, user_id]
    );
    return result;
  } catch (err) {
    if (!isMissingColumnError(err)) throw err;
  }

  const [result] = await db.query(
    `INSERT INTO notifications (title, message, type)
     VALUES (?, ?, ?)`,
    [title, message, type]
  );
  return result;
};

/**
 * Mark one notification as read, scoped to userId (plus legacy NULL user_id rows).
 */
exports.markRead = async (id, userId = null) => {
  if (userId !== null && userId !== undefined) {
    try {
      const [result] = await db.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE id = ? AND (user_id = ? OR user_id IS NULL)`,
        [id, userId]
      );
      return result;
    } catch (err) {
      if (!isMissingColumnError(err)) throw err;
    }
  }

  const [result] = await db.query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = ?`,
    [id]
  );
  return result;
};

/**
 * Mark all notifications for this user (and legacy NULL user_id rows) as read,
 * without modifying other users' notifications.
 */
exports.markAllRead = async (userId = null) => {
  try {
    if (userId !== null && userId !== undefined) {
      const [result] = await db.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE user_id = ? OR user_id IS NULL`,
        [userId]
      );
      return result;
    }
    const [result] = await db.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE user_id IS NULL`
    );
    return result;
  } catch (err) {
    if (!isMissingColumnError(err)) throw err;
  }

  const [result] = await db.query(
    `UPDATE notifications
     SET is_read = TRUE`
  );
  return result;
};

/**
 * Delete one notification, scoped to userId unless allowAny is explicitly set.
 */
exports.deleteNotification = async (id, userId = null, options = {}) => {
  if (!options.allowAny && userId !== null && userId !== undefined) {
    try {
      const [result] = await db.query(
        `DELETE FROM notifications
         WHERE id = ? AND (user_id = ? OR user_id IS NULL)`,
        [id, userId]
      );
      return result;
    } catch (err) {
      if (!isMissingColumnError(err)) throw err;
    }
  }

  const [result] = await db.query(
    `DELETE FROM notifications
     WHERE id = ?`,
    [id]
  );
  return result;
};

/**
 * Clear notifications for this user (and legacy NULL user_id rows)
 * without wiping other users' rows.
 */
exports.clearNotifications = async (userId = null) => {
  try {
    if (userId !== null && userId !== undefined) {
      const [result] = await db.query(
        `DELETE FROM notifications
         WHERE user_id = ? OR user_id IS NULL`,
        [userId]
      );
      return result;
    }
    const [result] = await db.query(
      `DELETE FROM notifications
       WHERE user_id IS NULL`
    );
    return result;
  } catch (err) {
    if (!isMissingColumnError(err)) throw err;
  }

  const [result] = await db.query(`DELETE FROM notifications`);
  return result;
};
