const express = require("express");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const transfersController = require("./transfers.controller");

const router = express.Router();

router.get(
  "/transfers",
  authenticate,
  authorize("transfers:read", "circulation:read"),
  transfersController.getTransfers
);

router.post(
  "/transfers",
  authenticate,
  authorize("transfers:create", "circulation:issue", "Admin"),
  transfersController.createTransfer
);

router.patch(
  "/transfers/:id/dispatch",
  authenticate,
  authorize("transfers:manage", "circulation:manage", "Admin"),
  transfersController.dispatchTransfer
);

router.patch(
  "/transfers/:id/receive",
  authenticate,
  authorize("transfers:manage", "circulation:return", "Admin"),
  transfersController.receiveTransfer
);

router.patch(
  "/transfers/:id/cancel",
  authenticate,
  authorize("transfers:manage", "circulation:manage", "Admin"),
  transfersController.cancelTransfer
);

module.exports = router;
