const express = require("express");
const { z } = require("zod");

const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { validate } = require("../../middleware/validate");
const controller = require("./circulation.controller");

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

const listBorrowingsQuerySchema = z.object({
  page: optionalPositiveInt,
  limit: optionalPositiveInt,
  status: optionalNonEmptyString,
  member_id: optionalPositiveInt,
  branch_id: optionalPositiveInt,
  q: optionalNonEmptyString,
});

const issueBookBodySchema = z
  .object({
    copy_barcode: optionalNonEmptyString,
    book_id: optionalPositiveInt,
    member_code: optionalNonEmptyString,
    member_id: optionalPositiveInt,
    branch_id: optionalPositiveInt,
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Boolean(data.member_code || data.member_id), {
    message: "member_code or member_id is required",
    path: ["member_code"],
  })
  .refine((data) => Boolean(data.copy_barcode || data.book_id), {
    message: "copy_barcode or book_id is required",
    path: ["copy_barcode"],
  });

const returnBookBodySchema = z
  .object({
    condition_grade: z
      .enum(["NEW", "GOOD", "FAIR", "DAMAGED", "LOST"])
      .optional()
      .default("GOOD"),
    damage_fee_paise: z.coerce.number().int().min(0).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .optional()
  .default({});

const markLostBodySchema = z
  .object({
    replacement_cost_paise: z.coerce.number().int().positive().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .optional()
  .default({});

const listReservationsQuerySchema = z.object({
  page: optionalPositiveInt,
  limit: optionalPositiveInt,
  status: optionalNonEmptyString,
  book_id: optionalPositiveInt,
  member_id: optionalPositiveInt,
});

const createReservationBodySchema = z
  .object({
    book_id: z.coerce.number().int().positive(),
    member_id: optionalPositiveInt,
    member_code: optionalNonEmptyString,
    pickup_branch_id: optionalPositiveInt,
  })
  .refine((data) => Boolean(data.member_id || data.member_code), {
    message: "member_id or member_code is required",
    path: ["member_id"],
  });

const router = express.Router();

router.get(
  "/borrowings",
  authenticate,
  authorize("circulation:read"),
  validate({ query: listBorrowingsQuerySchema }),
  controller.getBorrowings,
);

router.post(
  "/borrowings/issue",
  authenticate,
  authorize("circulation:issue"),
  validate({ body: issueBookBodySchema }),
  controller.issueBook,
);

router.post(
  "/borrowings/:id/return",
  authenticate,
  authorize("circulation:return"),
  validate({ params: idParamSchema, body: returnBookBodySchema }),
  controller.returnBook,
);

router.post(
  "/borrowings/:id/renew",
  authenticate,
  authorize("circulation:renew"),
  validate({ params: idParamSchema }),
  controller.renewBorrowing,
);

router.post(
  "/borrowings/:id/mark-lost",
  authenticate,
  authorize("circulation:manage"),
  validate({ params: idParamSchema, body: markLostBodySchema }),
  controller.markLost,
);

router.post(
  "/borrowings/overdue-reminders",
  authenticate,
  authorize("circulation:manage"),
  controller.sendOverdueReminders,
);

router.get(
  "/reservations",
  authenticate,
  authorize("reservations:read"),
  validate({ query: listReservationsQuerySchema }),
  controller.getReservations,
);

router.post(
  "/reservations",
  authenticate,
  authorize("reservations:create"),
  validate({ body: createReservationBodySchema }),
  controller.createReservation,
);

router.delete(
  "/reservations/:id",
  authenticate,
  authorize("reservations:cancel"),
  validate({ params: idParamSchema }),
  controller.cancelReservation,
);

module.exports = router;
