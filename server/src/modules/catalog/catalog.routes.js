const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { AppError } = require("../../middleware/errorHandler");
const catalogController = require("./catalog.controller");

const router = express.Router();

const uploadDir = path.join(__dirname, "../../uploads");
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
      new AppError("Only JPEG, PNG, and WebP image files are allowed", 400, {
        code: "INVALID_IMAGE_TYPE",
      }),
      false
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
  limits: { fileSize: 2 * 1024 * 1024 },
});

// Public OPAC routes
router.get("/opac/books", catalogController.getOpacBooks);
router.get("/opac/books/:id", catalogController.getOpacBook);
router.get("/opac/books/:id/citation", catalogController.getOpacBookCitation);

// Authenticated Catalog CRUD
router.get("/books", authenticate, authorize("catalog:read"), catalogController.getBooks);
router.get(
  "/books/isbn-lookup/:isbn",
  authenticate,
  authorize("catalog:create"),
  catalogController.lookupIsbn
);
router.post(
  "/books/import",
  authenticate,
  authorize("catalog:import", "catalog:create", "Admin"),
  catalogController.importBooks
);
router.get("/books/:id", authenticate, authorize("catalog:read"), catalogController.getBook);
router.post(
  "/books",
  authenticate,
  authorize("catalog:create"),
  upload.single("image"),
  catalogController.createBook
);
router.patch(
  "/books/:id",
  authenticate,
  authorize("catalog:update"),
  upload.single("image"),
  catalogController.updateBook
);
router.delete(
  "/books/:id",
  authenticate,
  authorize("catalog:delete"),
  catalogController.deleteBook
);

// Physical Inventory (book_copies)
router.get(
  "/books/:id/copies",
  authenticate,
  authorize("inventory:read"),
  catalogController.getBookCopies
);
router.post(
  "/books/:id/copies",
  authenticate,
  authorize("inventory:create"),
  catalogController.addBookCopy
);
router.patch(
  "/copies/:copyId",
  authenticate,
  authorize("inventory:update"),
  catalogController.updateBookCopy
);
router.get(
  "/copies/barcode/:barcode",
  authenticate,
  authorize("circulation:read"),
  catalogController.getCopyByBarcode
);
router.post(
  "/copies/labels/pdf",
  authenticate,
  authorize("inventory:read"),
  catalogController.getCopyLabelsPdf
);

module.exports = router;
