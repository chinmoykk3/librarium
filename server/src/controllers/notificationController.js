const service = require("../services/notificationService");

// GET
exports.getNotifications = async (req, res, next) => {
  try {
    const notifications = await service.getNotifications(req.user?.id);
    return res.json(notifications);
  } catch (err) {
    return next(err);
  }
};

// POST
exports.addNotification = async (req, res, next) => {
  try {
    await service.addNotification(req.body);
    return res.status(201).json({
      message: "Notification Added",
    });
  } catch (err) {
    return next(err);
  }
};

// PUT / PATCH
exports.markRead = async (req, res, next) => {
  try {
    await service.markRead(req.params.id, req.user?.id);
    return res.json({
      message: "Notification Updated",
    });
  } catch (err) {
    return next(err);
  }
};

// PUT / PATCH ALL
exports.markAllRead = async (req, res, next) => {
  try {
    await service.markAllRead(req.user?.id);
    return res.json({
      message: "All Notifications Read",
    });
  } catch (err) {
    return next(err);
  }
};

// DELETE ONE
exports.deleteNotification = async (req, res, next) => {
  try {
    await service.deleteNotification(req.params.id, req.user?.id);
    return res.json({
      message: "Deleted",
    });
  } catch (err) {
    return next(err);
  }
};

// DELETE ALL (scoped to req.user.id + legacy NULL rows)
exports.clearNotifications = async (req, res, next) => {
  try {
    await service.clearNotifications(req.user?.id);
    return res.json({
      message: "All Notifications Deleted",
    });
  } catch (err) {
    return next(err);
  }
};
