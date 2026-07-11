const express = require("express");
const router = express.Router();

const { getFines, payFine } = require("../controllers/fineController");

router.get("/", getFines);

router.put("/pay/:id", payFine);

module.exports = router;
