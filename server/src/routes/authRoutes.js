const express = require("express");
const { z } = require("zod");
const { validate } = require("../middleware/validate");
const { login, register } = require("../controllers/authController");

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

router.post("/login", validate({ body: loginSchema }), login);
router.post("/register", validate({ body: registerSchema }), register);

module.exports = router;
