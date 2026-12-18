const express = require("express");
const { z } = require("zod");

const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { validate } = require("../../middleware/validate");
const controller = require("./reports.controller");

const optionalPositiveInt = z.preprocess(
  (val) => (val === "" || val === null || val === undefined ? undefined : val),
  z.coerce.number().int().positive().optional(),
);

const exportQuerySchema = z.object({
  type: z.enum(["books", "members", "borrowings", "fines"]),
});

const dateStringSchema = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD").optional(),
);

const router = express.Router();

router.get(
  "/analytics/summary",
  authenticate,
  authorize("reports:read"),
  controller.getSummaryAnalytics,
);

router.get(
  "/analytics/turnover",
  authenticate,
  authorize("reports:read"),
  validate({ query: z.object({ limit: optionalPositiveInt }) }),
  controller.getTurnoverAnalytics,
);

router.get(
  "/analytics/dead-stock",
  authenticate,
  authorize("reports:read"),
  validate({
    query: z.object({
      months: optionalPositiveInt,
      limit: optionalPositiveInt,
    }),
  }),
  controller.getDeadStockAnalytics,
);

router.get(
  "/analytics/reconciliation",
  authenticate,
  authorize("reports:read"),
  validate({
    query: z.object({
      date: dateStringSchema,
      from: dateStringSchema,
      to: dateStringSchema,
    }),
  }),
  controller.getReconciliationAnalytics,
);

router.get(
  "/analytics/aging",
  authenticate,
  authorize("reports:read"),
  controller.getAgingAnalytics,
);

router.get(
  "/exports/excel",
  authenticate,
  authorize("reports:export"),
  validate({ query: exportQuerySchema }),
  controller.exportExcel,
);

router.get(
  "/exports/pdf",
  authenticate,
  authorize("reports:export"),
  validate({ query: exportQuerySchema }),
  controller.exportPdf,
);

module.exports = router;
