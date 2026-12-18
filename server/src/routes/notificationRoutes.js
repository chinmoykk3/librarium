const express = require("express");
const { authenticate } = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const controller = require("../controllers/notificationController");

const router = express.Router();

router.get("/", authenticate, controller.getNotifications);
router.post("/", authenticate, authorize("Admin"), controller.addNotification);
router.put("/:id/read", authenticate, controller.markRead);
router.patch("/:id/read", authenticate, controller.markRead);
router.put("/read/all", authenticate, controller.markAllRead);
router.patch("/read/all", authenticate, controller.markAllRead);
router.delete("/:id", authenticate, authorize("Admin"), controller.deleteNotification);
router.delete("/", authenticate, authorize("Admin"), controller.clearNotifications);

module.exports = router;
