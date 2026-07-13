const express = require("express");

const router = express.Router();

const controller = require("../controllers/notificationController");

router.get("/", controller.getNotifications);

router.post("/", controller.addNotification);

router.put("/:id/read", controller.markRead);

router.put("/read/all", controller.markAllRead);

router.delete("/:id", controller.deleteNotification);

router.delete("/", controller.clearNotifications);

module.exports = router;
