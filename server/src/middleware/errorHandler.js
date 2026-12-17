const logger = require("../config/logger");

/**
 * Operational application error with HTTP status code and optional code/details.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, options = {}) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    const opts =
      typeof options === "string" ? { code: options } : options || {};
    this.code = opts.code || null;
    this.details = opts.details || null;
    this.isOperational =
      opts.isOperational !== undefined ? opts.isOperational : statusCode < 500;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Express 404 handler for unmatched routes.
 */
const notFoundHandler = (req, res, next) => {
  next(
    new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, {
      code: "NOT_FOUND",
    })
  );
};

/**
 * Centralized Express error handler. Always includes top-level `message`.
 */
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = 500;
  let message = "Server Error";
  let code = null;
  let details = null;

  if (err instanceof AppError) {
    statusCode = err.statusCode || 500;
    message = err.message || "Server Error";
    code = err.code;
    details = err.details;
  } else if (err && err.name === "MulterError") {
    statusCode = 400;
    message = err.message || "Invalid file upload";
    code = err.code || "UPLOAD_ERROR";
  } else if (err && err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON payload";
    code = "INVALID_JSON";
  } else if (err && err.code === "ER_DUP_ENTRY") {
    statusCode = 409;
    message = "Duplicate record already exists";
    code = "DUPLICATE_ENTRY";
  } else if (err && err.statusCode && err.statusCode < 500) {
    statusCode = err.statusCode;
    message = err.message || "Bad Request";
  }

  if (statusCode >= 500) {
    logger.error(
      {
        err,
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
      },
      "Unhandled server error"
    );
  } else {
    logger.warn(
      {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        statusCode,
        code,
      },
      message
    );
  }

  const payload = {
    success: false,
    message,
  };
  if (code) payload.code = code;
  if (details) payload.details = details;
  if (req.id) payload.requestId = req.id;

  return res.status(statusCode).json(payload);
};

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
