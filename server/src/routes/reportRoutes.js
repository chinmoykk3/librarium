const express = require("express");
const { authenticate } = require("../middleware/authenticate");
const { getReports } = require("../controllers/reportController");

const router = express.Router();

router.get("/", authenticate, getReports);

module.exports = router;
