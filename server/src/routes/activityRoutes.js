const express = require("express");

const router = express.Router();

const controller = require("../controllers/activityController");

router.get("/", controller.getActivities);

router.post("/", controller.addActivity);

router.delete("/", controller.clearActivities);

module.exports = router;
