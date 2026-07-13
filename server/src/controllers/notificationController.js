const service = require("../services/notificationService");

// GET
exports.getNotifications = async (req, res) => {
  try {
    const notifications = await service.getNotifications();

    res.json(notifications);
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};

// POST
exports.addNotification = async (req, res) => {
  try {
    await service.addNotification(req.body);

    res.json({
      message: "Notification Added",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};

// PUT
exports.markRead = async (req, res) => {
  try {
    await service.markRead(req.params.id);

    res.json({
      message: "Notification Updated",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};

// PUT ALL
exports.markAllRead = async (req, res) => {
  try {
    await service.markAllRead();

    res.json({
      message: "All Notifications Read",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};

// DELETE ONE
exports.deleteNotification = async (req, res) => {
  try {
    await service.deleteNotification(req.params.id);

    res.json({
      message: "Deleted",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};

// DELETE ALL
exports.clearNotifications = async (req, res) => {
  try {
    await service.clearNotifications();

    res.json({
      message: "All Notifications Deleted",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};
