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

// Self-service Patron Profile (must stay before /members/:id)
router.get(
  "/members/me",
  authenticate,
  membersController.getMyMemberProfile
);

// Identity Card Registry & Barcode Scanner Lookup (must stay before /members/:id)
router.get(
  "/members/cards",
  authenticate,
  authorize("members:read"),
  membersController.listAllMemberCards
);
router.post(
  "/members/cards/labels/pdf",
  authenticate,
  authorize("members:read"),
  membersController.getBatchCardsPdf
);
router.get(
  "/members/scan/:code",
  authenticate,
  authorize("members:read", "circulation:read"),
  membersController.scanMemberCard
);
router.patch(
  "/members/cards/:cardId/revoke",
  authenticate,
  authorize("members:block", "members:update", "Admin"),
  membersController.revokeMemberCard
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

// Identity Cards & Clearance Certificates
router.get(
  "/members/:id/cards",
  authenticate,
  authorize("members:read"),
  membersController.getMemberCards
);
router.post(
  "/members/:id/cards",
  authenticate,
  authorize("members:create", "members:update", "Admin"),
  membersController.issueMemberCard
);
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
