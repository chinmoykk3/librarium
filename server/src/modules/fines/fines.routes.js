const express = require("express");
const { z } = require("zod");

const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { validate } = require("../../middleware/validate");
const controller = require("./fines.controller");

const optionalPositiveInt = z.preprocess(
  (val) => (val === "" || val === null || val === undefined ? undefined : val),
  z.coerce.number().int().positive().optional(),
);

const optionalNonEmptyString = z.preprocess(
  (val) =>
    typeof val === "string" && val.trim() === "" ? undefined : val,
  z.string().trim().min(1).optional(),
);

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const listFinesQuerySchema = z.object({
  page: optionalPositiveInt,
  limit: optionalPositiveInt,
  status: optionalNonEmptyString,
  member_id: optionalPositiveInt,
  fine_type: optionalNonEmptyString,
});

const waiveFineBodySchema = z.object({
  reason: z.string().trim().min(1, "Waiver reason is required").max(255),
  amount_paise: z.coerce.number().int().positive().optional(),
});

const collectPaymentBodySchema = z.object({
  fine_ids: z
    .array(z.coerce.number().int().positive())
    .min(1, "At least one fine_id is required"),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER"]),
  amount_paise: z.coerce.number().int().positive().optional(),
});

const router = express.Router();

router.get(
  "/fines",
  authenticate,
  authorize("fines:read"),
  validate({ query: listFinesQuerySchema }),
  controller.getFines,
);

router.post(
  "/fines/:id/waive",
  authenticate,
  authorize("fines:waive"),
  validate({ params: idParamSchema, body: waiveFineBodySchema }),
  controller.waiveFine,
);

router.post(
  "/payments",
  authenticate,
  authorize("fines:collect"),
  validate({ body: collectPaymentBodySchema }),
  controller.collectPayment,
);

router.get(
  "/payments/:id/receipt/pdf",
  authenticate,
  authorize("fines:read"),
  validate({ params: idParamSchema }),
  controller.getPaymentReceiptPdf,
);

router.post(
  "/payments/online/order",
  authenticate,
  authorize("fines:read", "fines:collect"),
  controller.createOnlineOrder,
);

router.post(
  "/payments/online/test-complete",
  authenticate,
  authorize("fines:collect", "Admin"),
  controller.completeTestOnlineOrder,
);

router.post(
  "/webhooks/payments/:provider",
  controller.handlePaymentWebhook,
);

module.exports = router;
