const express = require("express");
const router = express.Router();

const {
  getBorrowings,
  issueBook,
  returnBook,
} = require("../controllers/borrowController");

router.get("/", getBorrowings);
router.post("/issue", issueBook);
router.put("/return/:id", returnBook);

module.exports = router;