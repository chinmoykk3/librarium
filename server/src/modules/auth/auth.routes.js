const express = require("express");
const { z } = require("zod");
const { validate } = require("../../middleware/validate");
const { authenticate } = require("../../middleware/authenticate");
const controller = require("./auth.controller");

const router = express.Router();

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

const registerSchema = z.object({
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
});

const refreshSchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .optional()
  .default({});

const sessionIdParamsSchema = z.object({
  id: z.coerce.number().int().positive("Valid session id is required"),
});

router.post("/login", validate({ body: loginSchema }), controller.login);
router.post("/register", validate({ body: registerSchema }), controller.register);
router.post("/refresh", validate({ body: refreshSchema }), controller.refresh);
router.post("/logout", authenticate, controller.logout);
router.post("/logout-all", authenticate, controller.logoutAll);
router.get("/sessions", authenticate, controller.getSessions);
router.delete(
  "/sessions/:id",
  authenticate,
  validate({ params: sessionIdParamsSchema }),
  controller.revokeSession
);

module.exports = router;
