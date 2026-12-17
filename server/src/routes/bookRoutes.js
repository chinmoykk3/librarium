const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const { authenticate } = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const { AppError } = require("../middleware/errorHandler");
const {
  getBooks,
  getBook,
  addBook,
  updateBook,
  deleteBook,
} = require("../controllers/bookController");

const router = express.Router();

const uploadDir = path.join(__dirname, "../uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_IMAGE_TYPES = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file?.originalname || "").toLowerCase();
  const allowedExts = ALLOWED_IMAGE_TYPES[file?.mimetype];

  if (!allowedExts || !allowedExts.includes(ext)) {
    return cb(
      new AppError("Only JPEG, PNG, and WebP image files are allowed", 400),
      false,
    );
  }

  return cb(null, true);
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024,
  },
});

// Public endpoint for QR /book/:id landing page; list and mutations require auth
router.get("/", authenticate, getBooks);
router.get("/:id", getBook);

router.post(
  "/",
  authenticate,
  authorize("Admin"),
  upload.single("image"),
  addBook,
);

router.put(
  "/:id",
  authenticate,
  authorize("Admin"),
  upload.single("image"),
  updateBook,
);

router.delete("/:id", authenticate, authorize("Admin"), deleteBook);

router.upload = upload;
router.fileFilter = fileFilter;

module.exports = router;
