const express = require("express");

const { authenticate } = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const {
  getBorrowings,
  issueBook,
  returnBook,
} = require("../controllers/borrowController");

const router = express.Router();

router.get("/", authenticate, getBorrowings);
router.post("/issue", authenticate, authorize("Admin"), issueBook);
router.put("/return/:id", authenticate, authorize("Admin"), returnBook);

module.exports = router;
