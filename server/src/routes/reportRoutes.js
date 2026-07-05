const express = require("express");
const router = express.Router();

const {
  getBooksReport,
  getMembersReport,
  getBorrowingsReport,
} = require("../controllers/reportController");

router.get("/books", getBooksReport);
router.get("/members", getMembersReport);
router.get("/borrowings", getBorrowingsReport);

module.exports = router;
