const express = require("express");

const { authenticate } = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const { getFines, payFine } = require("../controllers/fineController");

const router = express.Router();

router.get("/", authenticate, getFines);
router.put("/pay/:id", authenticate, authorize("Admin"), payFine);

module.exports = router;
