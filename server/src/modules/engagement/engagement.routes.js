const express = require("express");
const { z } = require("zod");

const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { validate } = require("../../middleware/validate");
const engagementController = require("./engagement.controller");

const router = express.Router();

const numericIdParamsSchema = z.object({
  id: z.coerce.number().int().positive("Invalid numeric id"),
});

const bookIdParamsSchema = z.object({
  id: z.string().trim().min(1, "Book id is required").max(64),
});

const ACQUISITION_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "ORDERED",
  "RECEIVED",
  "DECLINED",
];

const listAcquisitionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(ACQUISITION_STATUSES).optional(),
  q: z.string().trim().max(200).optional(),
  sort: z
    .enum([
      "upvotes:desc",
      "upvotes:asc",
      "created_at:desc",
      "created_at:asc",
      "title:asc",
    ])
    .optional(),
});

const createAcquisitionBodySchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  author: z.string().trim().max(255).optional().nullable(),
  isbn: z.string().trim().max(32).optional().nullable(),
  category: z.string().trim().max(120).optional().nullable(),
  reason: z.string().trim().max(2000).optional().nullable(),
});

const updateAcquisitionBodySchema = z
  .object({
    status: z.enum(ACQUISITION_STATUSES).optional(),
    review_notes: z.string().trim().max(2000).optional().nullable(),
  })
  .refine(
    (data) => data.status !== undefined || data.review_notes !== undefined,
    { message: "Provide status or review_notes to update" }
  );

const createReviewBodySchema = z.object({
  rating: z.coerce
    .number()
    .int("Rating must be an integer")
    .min(1, "Rating must be between 1 and 5")
    .max(5, "Rating must be between 1 and 5"),
  review_text: z.string().trim().max(2000).optional().nullable(),
});

const moderateReviewBodySchema = z.object({
  status: z.enum(["PUBLISHED", "HIDDEN"]),
});

const listAuditsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(["IN_PROGRESS", "COMPLETED"]).optional(),
  branch_id: z.coerce.number().int().positive().optional(),
});

const startAuditBodySchema = z.object({
  title: z.string().trim().min(1, "Audit title is required").max(255),
  branch_id: z.coerce.number().int().positive().optional().nullable(),
  scope_category: z.string().trim().max(120).optional().nullable(),
});

const scanAuditBodySchema = z
  .object({
    barcode: z.string().trim().min(1).max(64).optional(),
    scanned_barcode: z.string().trim().min(1).max(64).optional(),
  })
  .refine(
    (data) => Boolean(data.barcode || data.scanned_barcode),
    { message: "Barcode is required" }
  );

// 1. Book Suggestions / Acquisitions
router.get(
  "/acquisition-requests",
  authenticate,
  validate({ query: listAcquisitionsQuerySchema }),
  engagementController.listAcquisitionRequests
);

router.post(
  "/acquisition-requests",
  authenticate,
  validate({ body: createAcquisitionBodySchema }),
  engagementController.createAcquisitionRequest
);

router.post(
  "/acquisition-requests/:id/vote",
  authenticate,
  validate({ params: numericIdParamsSchema }),
  engagementController.toggleAcquisitionVote
);

router.patch(
  "/acquisition-requests/:id",
  authenticate,
  authorize("Admin"),
  validate({ params: numericIdParamsSchema, body: updateAcquisitionBodySchema }),
  engagementController.updateAcquisitionRequestStatus
);

// 2. Book Reviews & Ratings
router.get(
  "/opac/books/:id/reviews",
  validate({ params: bookIdParamsSchema }),
  engagementController.getPublicBookReviews
);

router.post(
  "/books/:id/reviews",
  authenticate,
  validate({ params: bookIdParamsSchema, body: createReviewBodySchema }),
  engagementController.createBookReview
);

router.patch(
  "/reviews/:id",
  authenticate,
  authorize("Admin"),
  validate({ params: numericIdParamsSchema, body: moderateReviewBodySchema }),
  engagementController.moderateBookReview
);

// 3. Physical Shelf Stocktake Audits
router.get(
  "/inventory-audits",
  authenticate,
  authorize("Admin"),
  validate({ query: listAuditsQuerySchema }),
  engagementController.listInventoryAudits
);

router.post(
  "/inventory-audits",
  authenticate,
  authorize("Admin"),
  validate({ body: startAuditBodySchema }),
  engagementController.startInventoryAudit
);

router.post(
  "/inventory-audits/:id/scan",
  authenticate,
  authorize("Admin"),
  validate({ params: numericIdParamsSchema, body: scanAuditBodySchema }),
  engagementController.scanBarcodeInAudit
);

router.post(
  "/inventory-audits/:id/complete",
  authenticate,
  authorize("Admin"),
  validate({ params: numericIdParamsSchema }),
  engagementController.completeInventoryAudit
);

router.get(
  "/inventory-audits/:id/report",
  authenticate,
  authorize("Admin"),
  validate({ params: numericIdParamsSchema }),
  engagementController.getInventoryAuditReport
);

module.exports = router;
