const express = require("express");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const ctrl = require("./spaces.controller");

const router = express.Router();

router.get("/spaces", authenticate, authorize("spaces:read"), ctrl.getSpaces);
router.post("/spaces", authenticate, authorize("spaces:manage", "Admin"), ctrl.createSpace);

router.get("/space-bookings", authenticate, authorize("spaces:read"), ctrl.getBookings);
router.post("/space-bookings", authenticate, authorize("spaces:book", "spaces:manage", "Admin"), ctrl.createBooking);
router.patch("/space-bookings/:id", authenticate, authorize("spaces:manage", "Admin"), ctrl.updateBookingStatus);

router.get("/equipment", authenticate, authorize("spaces:read"), ctrl.getEquipment);
router.post("/equipment", authenticate, authorize("spaces:manage", "Admin"), ctrl.createEquipment);
router.get("/equipment/loans", authenticate, authorize("spaces:read"), ctrl.getEquipmentLoans);
router.post("/equipment/:id/issue", authenticate, authorize("spaces:manage", "Admin"), ctrl.issueEquipment);
router.post("/equipment/loans/:loanId/return", authenticate, authorize("spaces:manage", "Admin"), ctrl.returnEquipment);

module.exports = router;
