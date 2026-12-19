const express = require("express");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const controller = require("./automation.controller");

const router = express.Router();

router.get(
  "/automation/status",
  authenticate,
  authorize("automation:read", "settings:read"),
  controller.getStatus
);

router.post(
  "/automation/jobs/:jobName/run",
  authenticate,
  authorize("automation:run", "settings:write", "Admin"),
  controller.runJob
);

router.get(
  "/notification-templates",
  authenticate,
  authorize("settings:read"),
  controller.getTemplates
);

router.patch(
  "/notification-templates/:id",
  authenticate,
  authorize("settings:write", "Admin"),
  controller.updateTemplate
);

router.get(
  "/profile/notification-preferences",
  authenticate,
  controller.getMyPreferences
);

router.put(
  "/profile/notification-preferences",
  authenticate,
  controller.updateMyPreferences
);

module.exports = router;
