const express = require("express");
const router = express.Router();

const {
  getBooks,
  getBook,
  addBook,
  updateBook,
  deleteBook,
} = require("../controllers/bookController");

const multer = require("multer");
const path = require("path");

// ================================
// Multer Storage
// ================================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "src/uploads/");
  },

  filename: (req, file, cb) => {
    cb(
      null,
      Date.now() + path.extname(file.originalname)
    );
  },
});

const upload = multer({ storage });

// ================================
// Routes
// ================================
router.get("/", getBooks);

router.get("/:id", getBook);

router.post(
  "/",
  upload.single("image"),
  addBook
);

router.put(
  "/:id",
  upload.single("image"),
  updateBook
);

router.delete("/:id", deleteBook);

module.exports = router;