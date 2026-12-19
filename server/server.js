const { validateEnv } = require("./src/config/env");
const logger = require("./src/config/logger");
const db = require("./src/config/db");
const createApp = require("./src/app");
const {
  startInProcessScheduler,
  stopInProcessScheduler,
} = require("./src/modules/automation/automation.service");

const config = validateEnv();
const app = createApp({ corsOrigins: config.corsOrigins });

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, "Librarium server listening");
  startInProcessScheduler();
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Graceful shutdown initiated");
  stopInProcessScheduler();

  const forceExitTimer = setTimeout(() => {
    logger.error("Graceful shutdown timed out; forcing exit");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close(async (closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr }, "Error closing HTTP server");
    }

    try {
      await db.end();
      logger.info("Database pool closed");
      process.exit(closeErr ? 1 : 0);
    } catch (dbErr) {
      logger.error({ err: dbErr }, "Error closing database pool");
      process.exit(1);
    }
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "Unhandled promise rejection");
});

process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught exception");
  shutdown("uncaughtException");
});

module.exports = { app, server, shutdown };
