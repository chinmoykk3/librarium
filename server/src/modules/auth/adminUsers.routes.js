const express = require("express");
const { z } = require("zod");
const { validate } = require("../../middleware/validate");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const controller = require("./auth.controller");

const router = express.Router();

const roleEnum = z.enum([
  "SUPER_ADMIN",
  "Admin",
  "LIBRARIAN",
  "ASSISTANT",
  "FACULTY",
  "STUDENT",
  "Student",
  "PUBLIC",
]);

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  role: z.string().trim().min(1).max(50).optional(),
  q: z.string().trim().max(150).optional(),
});

const createStaffUserSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(150),
  email: z.string().trim().email("Valid email is required").max(190),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
  phone: z.string().trim().max(30).optional().nullable(),
  role: roleEnum,
  status: z.enum(["ACTIVE", "LOCKED", "DISABLED"]).optional().default("ACTIVE"),
});

const userIdParamsSchema = z.object({
  id: z.coerce.number().int().positive("Valid user id is required"),
});

const updateUserRoleSchema = z.object({
  role: roleEnum,
});

router.use(authenticate, authorize("Admin", "SUPER_ADMIN"));

router.get(
  "/",
  validate({ query: listUsersQuerySchema }),
  controller.listUsers
);
router.post(
  "/",
  validate({ body: createStaffUserSchema }),
  controller.createStaffUser
);
router.patch(
  "/:id/role",
  validate({ params: userIdParamsSchema, body: updateUserRoleSchema }),
  controller.updateUserRole
);

module.exports = router;
