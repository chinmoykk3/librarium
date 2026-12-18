const express = require("express");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const membersController = require("./members.controller");

const router = express.Router();

// Membership Tiers
router.get(
  "/membership-tiers",
  authenticate,
  authorize("members:read"),
  membersController.getMembershipTiers
);
router.post(
  "/membership-tiers",
  authenticate,
  authorize("settings:write"),
  membersController.createMembershipTier
);
router.patch(
  "/membership-tiers/:id",
  authenticate,
  authorize("settings:write"),
  membersController.updateMembershipTier
);

// Members CRUD
router.get(
  "/members",
  authenticate,
  authorize("members:read"),
  membersController.getMembers
);
router.post(
  "/members/import",
  authenticate,
  authorize("members:import", "members:create", "Admin"),
  membersController.importMembers
);
router.get(
  "/members/:id",
  authenticate,
  authorize("members:read"),
  membersController.getMember
);
router.post(
  "/members",
  authenticate,
  authorize("members:create"),
  membersController.createMember
);
router.patch(
  "/members/:id",
  authenticate,
  authorize("members:update"),
  membersController.updateMember
);
router.delete(
  "/members/:id",
  authenticate,
  authorize("members:delete"),
  membersController.deleteMember
);

// Patron Blocks / Suspensions
router.post(
  "/members/:id/blocks",
  authenticate,
  authorize("members:block"),
  membersController.blockMember
);
router.delete(
  "/members/:id/blocks",
  authenticate,
  authorize("members:block"),
  membersController.unblockMember
);

// PDF Cards & Clearance Certificates
router.get(
  "/members/:id/card/pdf",
  authenticate,
  authorize("members:read"),
  membersController.getMemberCardPdf
);
router.get(
  "/members/:id/clearance/pdf",
  authenticate,
  authorize("members:clearance"),
  membersController.getMemberClearancePdf
);

module.exports = router;
