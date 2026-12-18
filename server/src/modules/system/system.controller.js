const db = require("../../config/db");
const logger = require("../../config/logger");
const { extractClientIp } = require("../auth/auth.service");
const systemService = require("./system.service");

function loadApiResponse() {
  let resolved;
  try {
    resolved = require.resolve("../../utils/apiResponse");
  } catch (err) {
    if (err && err.code === "MODULE_NOT_FOUND") {
      return {
        sendSuccess(res, data, statusCode = 200, meta = {}) {
          const code = typeof statusCode === "number" ? statusCode : 200;
          return res.status(code).json({
            success: true,
            data,
            meta: {
              requestId: res.req?.id,
              timestamp: new Date().toISOString(),
              ...meta,
            },
          });
        },
        sendPaginated(res, data = [], pagination = {}, statusCode = 200) {
          const page = Number(pagination.page) || 1;
          const limit = Number(pagination.limit) || 20;
          const total = Number(pagination.total) || 0;
          return res.status(statusCode).json({
            success: true,
            data,
            meta: {
              page,
              limit,
              total,
              totalPages: Math.max(1, Math.ceil(total / limit)),
              ...(pagination.sort ? { sort: pagination.sort } : {}),
              requestId: res.req?.id,
              timestamp: new Date().toISOString(),
            },
          });
        },
        sendError(
          res,
          statusCode = 500,
          message = "Error",
          code = "INTERNAL_ERROR",
          details = null
        ) {
          return res.status(statusCode).json({
            success: false,
            error: {
              code,
              message,
              ...(details ? { details } : {}),
            },
            meta: {
              requestId: res.req?.id,
              timestamp: new Date().toISOString(),
            },
          });
        },
      };
    }
    throw err;
  }
  return require(resolved);
}

const { sendSuccess, sendPaginated, sendError } = loadApiResponse();

function actorFromReq(req) {
  return {
    id: req.user?.id || null,
    role: req.user?.role || null,
    ip: extractClientIp(req),
    requestId: req.id || null,
  };
}

// ---------- Branches ----------

exports.listBranches = async (req, res, next) => {
  try {
    const branches = await systemService.listBranches({
      activeOnly: req.query.activeOnly,
    });
    return sendSuccess(res, branches, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.createBranch = async (req, res, next) => {
  try {
    const branch = await systemService.createBranch(req.body, actorFromReq(req));
    return sendSuccess(res, branch, 201, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.updateBranch = async (req, res, next) => {
  try {
    const branch = await systemService.updateBranch(
      req.params.id,
      req.body,
      actorFromReq(req)
    );
    return sendSuccess(res, branch, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

// ---------- Holidays ----------

exports.listHolidays = async (req, res, next) => {
  try {
    const holidays = await systemService.listHolidays(req.query);
    return sendSuccess(res, holidays, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.createHoliday = async (req, res, next) => {
  try {
    const holiday = await systemService.createHoliday(
      req.body,
      actorFromReq(req)
    );
    return sendSuccess(res, holiday, 201, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.deleteHoliday = async (req, res, next) => {
  try {
    const result = await systemService.deleteHoliday(
      req.params.id,
      actorFromReq(req)
    );
    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

// ---------- Audit Logs ----------

exports.listAuditLogs = async (req, res, next) => {
  try {
    const { items, pagination } = await systemService.listAuditLogs(req.query);
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
};

// ---------- Health Probes ----------

exports.healthLive = (req, res) => {
  return sendSuccess(res, systemService.getLiveStatus(), 200, {
    requestId: req.id,
  });
};

exports.healthReady = async (req, res) => {
  const dbClient = req.app?.locals?.dbClient || db;
  try {
    const status = await systemService.getReadyStatus(dbClient);
    return sendSuccess(res, status, 200, { requestId: req.id });
  } catch (err) {
    logger.error({ err, requestId: req.id }, "v1 readiness check failed");
    return sendError(
      res,
      503,
      "Database readiness check failed",
      "SERVICE_UNAVAILABLE",
      [{ field: "database", reason: "disconnected" }]
    );
  }
};

// ---------- Notifications (v1 user-scoped) ----------

exports.listNotifications = async (req, res, next) => {
  try {
    const notifications = await systemService.listNotifications(req.user?.id);
    return sendSuccess(res, notifications, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.createNotification = async (req, res, next) => {
  try {
    const result = await systemService.createNotification(req.body);
    return sendSuccess(
      res,
      { id: result?.insertId || null, message: "Notification Added" },
      201,
      { requestId: req.id }
    );
  } catch (err) {
    return next(err);
  }
};

exports.markNotificationRead = async (req, res, next) => {
  try {
    await systemService.markNotificationRead(req.params.id, req.user?.id);
    return sendSuccess(res, { updated: true }, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.markAllNotificationsRead = async (req, res, next) => {
  try {
    await systemService.markAllNotificationsRead(req.user?.id);
    return sendSuccess(res, { updatedAll: true }, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.deleteNotification = async (req, res, next) => {
  try {
    await systemService.deleteNotification(req.params.id, req.user?.id);
    return sendSuccess(res, { deleted: true }, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.clearNotifications = async (req, res, next) => {
  try {
    await systemService.clearUserNotifications(req.user?.id);
    return sendSuccess(res, { cleared: true }, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

// ---------- Announcements ----------

exports.listActiveAnnouncements = async (req, res, next) => {
  try {
    const items = await systemService.listActiveAnnouncements();
    return sendSuccess(res, items, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.listAllAnnouncements = async (req, res, next) => {
  try {
    const items = await systemService.listAllAnnouncements();
    return sendSuccess(res, items, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.createAnnouncement = async (req, res, next) => {
  try {
    const created = await systemService.createAnnouncement(
      req.body,
      actorFromReq(req)
    );
    return sendSuccess(res, created, 201, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.updateAnnouncement = async (req, res, next) => {
  try {
    const updated = await systemService.updateAnnouncement(
      req.params.id,
      req.body,
      actorFromReq(req)
    );
    return sendSuccess(res, updated, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.deleteAnnouncement = async (req, res, next) => {
  try {
    const result = await systemService.deleteAnnouncement(
      req.params.id,
      actorFromReq(req)
    );
    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};
