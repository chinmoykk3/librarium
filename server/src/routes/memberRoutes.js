const express = require("express");
const router = express.Router();

const {
  getMembers,
  getMember,
  addMember,
  updateMember,
  deleteMember,
} = require("../controllers/memberController");

// Get all members
router.get("/", getMembers);

// Get one member
router.get("/:id", getMember);

// Add member
router.post("/", addMember);

// Update member
router.put("/:id", updateMember);

// Delete member
router.delete("/:id", deleteMember);

module.exports = router;