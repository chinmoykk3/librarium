/**
 * Standard REST API v1 JSON response envelope helpers (BACKEND_ARCHITECTURE.md §4.3).
 */

function buildMeta(res, extra = {}) {
  const meta = {
    timestamp: new Date().toISOString(),
  };

  const requestId =
    res?.req?.id ||
    (typeof res?.getHeader === "function" ? res.getHeader("X-Request-Id") : null);

  if (requestId) {
    meta.requestId = requestId;
  }

  if (extra && typeof extra === "object") {
    for (const [key, value] of Object.entries(extra)) {
      if (value !== undefined) {
        meta[key] = value;
      }
    }
  }

  return meta;
}

/**
 * Send a standardized success envelope:
 * { success: true, data, meta: { requestId, timestamp, ... } }
 *
 * Supports:
 * - sendSuccess(res, data, 201, meta)
 * - sendSuccess(res, data, { statusCode: 201, meta })
 */
function sendSuccess(res, data = null, statusOrOptions = 200, extraMeta = {}) {
  let statusCode = 200;
  let metaInput = extraMeta;

  if (typeof statusOrOptions === "number") {
    statusCode = statusOrOptions;
  } else if (statusOrOptions && typeof statusOrOptions === "object") {
    statusCode = Number(statusOrOptions.statusCode) || 200;
    if (statusOrOptions.meta && typeof statusOrOptions.meta === "object") {
      metaInput = statusOrOptions.meta;
    } else {
      const { statusCode: _ignored, ...rest } = statusOrOptions;
      metaInput = rest;
    }
  }

  return res.status(statusCode).json({
    success: true,
    data,
    meta: buildMeta(res, metaInput),
  });
}

/**
 * Send a standardized paginated list envelope:
 * { success: true, data: [...], meta: { page, limit, total, totalPages, sort?, requestId, timestamp } }
 */
function sendPaginated(res, data = [], pagination = {}, statusCode = 200) {
  const page = Math.max(1, Number(pagination?.page) || 1);
  const limit = Math.max(1, Number(pagination?.limit) || 20);
  const total = Math.max(0, Number(pagination?.total) || 0);
  const totalPages =
    pagination?.totalPages !== undefined
      ? Math.max(0, Number(pagination.totalPages) || 0)
      : total === 0
        ? 0
        : Math.ceil(total / limit);

  const {
    page: _p,
    limit: _l,
    total: _t,
    totalPages: _tp,
    ...restMeta
  } = pagination && typeof pagination === "object" ? pagination : {};

  return res.status(statusCode).json({
    success: true,
    data: Array.isArray(data) ? data : [],
    meta: buildMeta(res, {
      page,
      limit,
      total,
      totalPages,
      ...restMeta,
    }),
  });
}

/**
 * Send a standardized error envelope:
 * { success: false, error: { code, message, details? }, meta: { requestId, timestamp } }
 *
 * Supports:
 * - sendError(res, 404, "Book not found", "BOOK_NOT_FOUND", details)
 * - sendError(res, 400, { code, message, details })
 * - sendError(res, err) // AppError or Error with optional statusCode/code/details
 */
function sendError(
  res,
  statusOrErr = 500,
  messageOrOptions = "Server Error",
  code = null,
  details = null,
) {
  let statusCode = 500;
  let errorCode = code || "INTERNAL_ERROR";
  let errorMessage = "Server Error";
  let errorDetails = details || null;
  let extraMeta = {};

  if (statusOrErr && typeof statusOrErr === "object") {
    statusCode = Number(statusOrErr.statusCode) || 500;
    errorMessage = statusOrErr.message || "Server Error";
    errorCode =
      statusOrErr.code || (statusCode >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST");
    errorDetails = statusOrErr.details || null;
  } else {
    statusCode = Number(statusOrErr) || 500;
    if (messageOrOptions && typeof messageOrOptions === "object") {
      errorMessage = messageOrOptions.message || "Server Error";
      errorCode =
        messageOrOptions.code ||
        code ||
        (statusCode >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST");
      errorDetails = messageOrOptions.details || details || null;
      if (messageOrOptions.meta && typeof messageOrOptions.meta === "object") {
        extraMeta = messageOrOptions.meta;
      }
    } else {
      errorMessage = messageOrOptions || "Server Error";
      errorCode =
        code || (statusCode >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST");
    }
  }

  const errorPayload = {
    code: errorCode,
    message: errorMessage,
  };
  if (errorDetails !== null && errorDetails !== undefined) {
    errorPayload.details = errorDetails;
  }

  return res.status(statusCode).json({
    success: false,
    error: errorPayload,
    meta: buildMeta(res, extraMeta),
  });
}

module.exports = {
  sendSuccess,
  sendPaginated,
  sendError,
};
