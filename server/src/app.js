const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

require("./config/env");
const { parseCorsOrigins } = require("./config/env");
const logger = require("./config/logger");
const db = require("./config/db");
const {
  AppError,
  notFoundHandler,
  errorHandler,
} = require("./middleware/errorHandler");
const { metricsMiddleware } = require("./middleware/metrics");

// Legacy /api/* routes
const authRoutes = require("./routes/authRoutes");
const bookRoutes = require("./routes/bookRoutes");
const memberRoutes = require("./routes/memberRoutes");
const borrowRoutes = require("./routes/borrowRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const reportRoutes = require("./routes/reportRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const fineRoutes = require("./routes/fineRoutes");
const profileRoutes = require("./routes/profileRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const searchRoutes = require("./routes/searchRoutes");
const activityRoutes = require("./routes/activityRoutes");

// Phase 1 /api/v1/* routes
const authV1Routes = require("./modules/auth/auth.routes");
const adminUsersV1Routes = require("./modules/auth/adminUsers.routes");
const systemV1Routes = require("./modules/system/system.routes");
const docsRoutes = require("./routes/docsRoutes");

/**
 * Safely resolves and mounts an optional Phase 1 module router.
 * Skips ONLY when that exact unmerged module file is not yet present on disk;
 * rethrows all syntax, runtime, or nested-dependency errors.
 */
function mountOptionalRouter(app, mountPath, relativeModulePath) {
  let resolvedPath;
  try {
    resolvedPath = require.resolve(relativeModulePath);
  } catch (err) {
    if (err && err.code === "MODULE_NOT_FOUND") {
      const normalized = relativeModulePath
        .replace(/^\.\//, "")
        .replace(/\//g, path.sep);
      const msg = String(err.message || "");
      if (msg.includes(relativeModulePath) || msg.includes(normalized)) {
        return false;
      }
    }
    throw err;
  }

  const router = require(resolvedPath);
  app.use(mountPath, router);
  return true;
}

/**
 * Attaches X-Request-Id header and req.id for request correlation.
 */
function requestIdMiddleware(req, res, next) {
  const incoming = req.headers["x-request-id"];
  const requestId =
    typeof incoming === "string" && incoming.trim().length > 0
      ? incoming.trim().slice(0, 64)
      : crypto.randomUUID();

  req.id = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
}

/**
 * Structured request logging without leaking sensitive headers or payloads.
 */
function requestLoggerMiddleware(req, res, next) {
  const start = Date.now();
  res.on("finish", () => {
    logger.info(
      {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      },
      "HTTP request completed"
    );
  });
  next();
}

/**
 * Express application factory (testable without binding a TCP port).
 * @param {object} [options]
 * @param {string|string[]} [options.corsOrigins]
 * @param {number} [options.authRateLimitMax]
 * @param {number} [options.authRateLimitWindowMs]
 * @param {{ query: Function }} [options.dbClient]
 */
function createApp(options = {}) {
  const app = express();

  const uploadsDir = path.join(__dirname, "uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });

  const allowedOrigins = Array.isArray(options.corsOrigins)
    ? options.corsOrigins
    : parseCorsOrigins(options.corsOrigins || process.env.CORS_ORIGINS);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(
          new AppError("Origin not allowed by CORS", 403, {
            code: "CORS_FORBIDDEN",
          })
        );
      },
      credentials: true,
    })
  );

  app.use(requestIdMiddleware);
  app.use(metricsMiddleware);
  app.use(requestLoggerMiddleware);

  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  const authLimiter = rateLimit({
    windowMs:
      options.authRateLimitWindowMs ||
      Number(process.env.RATE_LIMIT_WINDOW_MS) ||
      15 * 60 * 1000,
    max:
      options.authRateLimitMax ||
      Number(process.env.RATE_LIMIT_AUTH_MAX) ||
      20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many authentication attempts. Please try again later.",
      code: "RATE_LIMIT_EXCEEDED",
    },
  });

  app.use("/uploads", express.static(uploadsDir));

  const dbClient = options.dbClient || db;
  app.locals.dbClient = dbClient;

  app.get("/", (req, res) => {
    res.send("Librarium API Running");
  });

  app.get("/api/health", async (req, res) => {
    try {
      await dbClient.query("SELECT 1");
      return res.json({
        status: "ok",
        database: "connected",
      });
    } catch (err) {
      logger.error({ err, requestId: req.id }, "Health check failed");
      return res.status(503).json({
        status: "error",
        database: "disconnected",
        message: "Database health check failed",
      });
    }
  });

  // Existing /api/* routes (backward-compatible)
  app.use("/api/auth", authLimiter, authRoutes);
  app.use("/api/books", bookRoutes);
  app.use("/api/members", memberRoutes);
  app.use("/api/borrowings", borrowRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/fines", fineRoutes);
  app.use("/api/profile", profileRoutes);
  app.use("/api/settings", settingsRoutes);
  app.use("/api/search", searchRoutes);
  app.use("/api/activity", activityRoutes);

  // Phase 1 /api/v1/* modular routes
  app.use("/api/v1/auth", authLimiter, authV1Routes);
  app.use("/api/v1/admin/users", adminUsersV1Routes);
  app.use("/api/v1", systemV1Routes);
  app.use("/api/v1", docsRoutes);

  mountOptionalRouter(app, "/api/v1", "./modules/catalog/catalog.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/members/members.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/circulation/circulation.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/fines/fines.routes");
  mountOptionalRouter(app, "/api/v1/reports", "./modules/reports/reports.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/engagement/engagement.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/transfers/transfers.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/automation/automation.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/acquisitions/acquisitions.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/spaces/spaces.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/digital/digital.routes");
  mountOptionalRouter(app, "/api/v1", "./modules/ecosystem/ecosystem.routes");

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

createApp.createApp = createApp;
createApp.mountOptionalRouter = mountOptionalRouter;

module.exports = createApp;
