const express = require("express");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const ctrl = require("./acquisitions.controller");

const router = express.Router();

router.get("/vendors", authenticate, authorize("acquisitions:read", "Admin"), ctrl.getVendors);
router.post("/vendors", authenticate, authorize("acquisitions:create", "Admin"), ctrl.createVendor);

router.get("/budgets", authenticate, authorize("acquisitions:read", "Admin"), ctrl.getBudgets);
router.post("/budgets", authenticate, authorize("acquisitions:create", "Admin"), ctrl.createBudget);

router.get("/purchase-orders", authenticate, authorize("acquisitions:read", "Admin"), ctrl.getPurchaseOrders);
router.post("/purchase-orders", authenticate, authorize("acquisitions:create", "Admin"), ctrl.createPurchaseOrder);
router.patch("/purchase-orders/:id/status", authenticate, authorize("acquisitions:approve", "Admin"), ctrl.updatePurchaseOrderStatus);
router.post("/purchase-orders/:id/receive", authenticate, authorize("acquisitions:receive", "Admin"), ctrl.receivePurchaseOrder);

router.get("/serials", authenticate, authorize("acquisitions:read", "Admin"), ctrl.getSerials);
router.post("/serials", authenticate, authorize("acquisitions:create", "Admin"), ctrl.createSerial);
router.get("/serials/:id/issues", authenticate, authorize("acquisitions:read", "Admin"), ctrl.getSerialIssues);
router.post("/serials/:id/issues", authenticate, authorize("acquisitions:create", "Admin"), ctrl.addSerialIssue);
router.patch("/serials/issues/:issueId", authenticate, authorize("acquisitions:receive", "Admin"), ctrl.updateSerialIssue);

module.exports = router;
