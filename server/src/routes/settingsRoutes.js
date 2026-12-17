const express = require("express");
const { z } = require("zod");
const { authenticate } = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const {
  getSettings,
  updateSettings,
} = require("../controllers/settingsController");

const router = express.Router();

const updateSettingsSchema = z.object({
  library_name: z.string().trim().min(1, "Library name is required").max(150),
  library_email: z
    .string()
    .trim()
    .email("Valid library email is required")
    .or(z.literal(""))
    .optional()
    .nullable()
    .default(""),
  library_phone: z.string().trim().max(30).optional().nullable().default(""),
  library_address: z.string().trim().max(500).optional().nullable().default(""),
  borrow_days: z.coerce
    .number({ message: "Borrow days must be a number" })
    .int("Borrow days must be a whole number")
    .min(1, "Borrow days must be at least 1")
    .max(365, "Borrow days cannot exceed 365"),
  fine_per_day: z.coerce
    .number({ message: "Fine per day must be a number" })
    .min(0, "Fine per day cannot be negative")
    .max(10000, "Fine per day is too large"),
  max_books: z.coerce
    .number({ message: "Max books must be a number" })
    .int("Max books must be a whole number")
    .min(1, "Max books must be at least 1")
    .max(100, "Max books cannot exceed 100"),
});

router.get("/", authenticate, getSettings);
router.put(
  "/",
  authenticate,
  authorize("Admin"),
  validate({ body: updateSettingsSchema }),
  updateSettings
);

module.exports = router;
