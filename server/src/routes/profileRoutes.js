const express = require("express");
const { z } = require("zod");
const { authenticate } = require("../middleware/authenticate");
const { validate } = require("../middleware/validate");
const {
  getProfile,
  updateProfile,
} = require("../controllers/profileController");

const router = express.Router();

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(1, "Full name is required").max(150),
  phone: z.string().trim().max(30).optional().nullable(),
});

router.get("/", authenticate, getProfile);
router.put("/", authenticate, validate({ body: updateProfileSchema }), updateProfile);

module.exports = router;
