const express = require("express");

const { authenticate } = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const {
  getMembers,
  getMember,
  addMember,
  updateMember,
  deleteMember,
} = require("../controllers/memberController");

const router = express.Router();

router.get("/", authenticate, getMembers);
router.get("/:id", authenticate, getMember);
router.post("/", authenticate, authorize("Admin"), addMember);
router.put("/:id", authenticate, authorize("Admin"), updateMember);
router.delete("/:id", authenticate, authorize("Admin"), deleteMember);

module.exports = router;
