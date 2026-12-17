const express = require("express");
const { authenticate } = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const controller = require("../controllers/activityController");

const router = express.Router();

router.get("/", authenticate, controller.getActivities);
router.post("/", authenticate, authorize("Admin"), controller.addActivity);
router.delete("/", authenticate, authorize("Admin"), controller.clearActivities);

module.exports = router;
