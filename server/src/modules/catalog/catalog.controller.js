const fs = require("fs");
const catalogService = require("./catalog.service");
const { sendSuccess, sendPaginated } = require("../../utils/apiResponse");

function removeUploadedFile(file) {
  if (!file?.path) return;
  fs.unlink(file.path, () => {});
}

function getActor(req) {
  return {
    userId: req.user?.id ?? null,
    role: req.user?.role ?? null,
    ipAddress: req.ip ?? null,
    requestId: req.id ?? null,
  };
}

exports.getOpacBooks = async (req, res, next) => {
  try {
    const { items, meta } = await catalogService.listBooks(req.query);
    return sendPaginated(res, items, meta);
  } catch (err) {
    return next(err);
  }
};

exports.getOpacBook = async (req, res, next) => {
  try {
    const book = await catalogService.getBookDetails(req.params.id);
    return sendSuccess(res, book);
  } catch (err) {
    return next(err);
  }
};

exports.getOpacBookCitation = async (req, res, next) => {
  try {
    const format = req.query.format || "bibtex";
    const result = await catalogService.getBookCitation(req.params.id, format);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.getBooks = async (req, res, next) => {
  try {
    const { items, meta } = await catalogService.listBooks(req.query);
    return sendPaginated(res, items, meta);
  } catch (err) {
    return next(err);
  }
};

exports.getBook = async (req, res, next) => {
  try {
    const book = await catalogService.getBookDetails(req.params.id);
    return sendSuccess(res, book);
  } catch (err) {
    return next(err);
  }
};

exports.createBook = async (req, res, next) => {
  try {
    const uploadedImage = req.file ? req.file.filename : null;
    const book = await catalogService.createBook(
      req.body,
      getActor(req),
      uploadedImage
    );
    return sendSuccess(res, book, 201);
  } catch (err) {
    removeUploadedFile(req.file);
    return next(err);
  }
};

exports.updateBook = async (req, res, next) => {
  try {
    const uploadedImage = req.file ? req.file.filename : null;
    const book = await catalogService.updateBook(
      req.params.id,
      req.body,
      getActor(req),
      uploadedImage
    );
    return sendSuccess(res, book);
  } catch (err) {
    removeUploadedFile(req.file);
    return next(err);
  }
};

exports.deleteBook = async (req, res, next) => {
  try {
    const result = await catalogService.deleteBook(req.params.id, getActor(req));
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.getBookCopies = async (req, res, next) => {
  try {
    const result = await catalogService.listBookCopies(req.params.id);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.addBookCopy = async (req, res, next) => {
  try {
    const result = await catalogService.addBookCopy(
      req.params.id,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

exports.updateBookCopy = async (req, res, next) => {
  try {
    const result = await catalogService.updateBookCopy(
      req.params.copyId,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.getCopyByBarcode = async (req, res, next) => {
  try {
    const result = await catalogService.lookupCopyByBarcode(req.params.barcode);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.lookupIsbn = async (req, res, next) => {
  try {
    const result = await catalogService.lookupIsbnMetadata(req.params.isbn);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.importBooks = async (req, res, next) => {
  try {
    const dryRun = req.query.dryRun ?? req.body?.dryRun;
    const skipErrors = req.query.skipErrors ?? req.body?.skipErrors;
    const result = await catalogService.bulkImportBooks(
      { ...req.body, dryRun, skipErrors },
      getActor(req)
    );
    return sendSuccess(res, result, result.dryRun ? 200 : 201);
  } catch (err) {
    return next(err);
  }
};

exports.getCopyLabelsPdf = async (req, res, next) => {
  try {
    const { buffer, filename } = await catalogService.generateCopyLabelsPdf(
      req.body
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", buffer.length);
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
};
