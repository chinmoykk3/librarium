const pino = require("pino");

const REDACT_PATHS = [
  "authorization",
  "cookie",
  "password",
  "token",
  "*.authorization",
  "*.cookie",
  "*.password",
  "*.token",
  "req.headers.authorization",
  "req.headers.cookie",
  "headers.authorization",
  "headers.cookie",
  "req.body.password",
  "req.body.token",
];

function createLogger(options = {}, destination) {
  const level =
    options.level ||
    process.env.LOG_LEVEL ||
    (process.env.NODE_ENV === "test" ? "silent" : "info");

  return pino(
    {
      level,
      redact: {
        paths: REDACT_PATHS,
        censor: "[REDACTED]",
      },
      ...options,
    },
    destination
  );
}

const logger = createLogger();
logger.createLogger = createLogger;
logger.REDACT_PATHS = REDACT_PATHS;

module.exports = logger;
