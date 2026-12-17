const path = require("path");
const dotenv = require("dotenv");
const { z } = require("zod");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const baseSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  DB_HOST: z.string().trim().min(1).optional(),
  DB_USER: z.string().trim().min(1).optional(),
  DB_PASSWORD: z.string().default(""),
  DB_NAME: z.string().trim().min(1).optional(),
  JWT_SECRET: z.string().min(1, "JWT_SECRET is required"),
  JWT_EXPIRES_IN: z.string().trim().min(1).default("7d"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .optional(),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(20),
});

const runtimeSchema = baseSchema.superRefine((data, ctx) => {
  if (data.NODE_ENV !== "test") {
    for (const key of ["DB_HOST", "DB_USER", "DB_NAME"]) {
      if (!data[key]) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} is required when NODE_ENV is ${data.NODE_ENV}`,
        });
      }
    }
  }
});

function parseCorsOrigins(raw = process.env.CORS_ORIGINS) {
  return String(raw || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function validateEnv(rawEnv = process.env) {
  const result = runtimeSchema.safeParse(rawEnv);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return {
    ...result.data,
    corsOrigins: parseCorsOrigins(result.data.CORS_ORIGINS),
  };
}

let cachedEnv = null;
if (process.env.NODE_ENV !== "test") {
  cachedEnv = validateEnv(process.env);
}

module.exports = {
  envSchema: runtimeSchema,
  validateEnv,
  parseCorsOrigins,
  get env() {
    if (cachedEnv) return cachedEnv;
    return {
      NODE_ENV: process.env.NODE_ENV || "development",
      PORT: Number(process.env.PORT) || 5000,
      DB_HOST: process.env.DB_HOST,
      DB_USER: process.env.DB_USER,
      DB_PASSWORD: process.env.DB_PASSWORD || "",
      DB_NAME: process.env.DB_NAME,
      JWT_SECRET: process.env.JWT_SECRET,
      JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
      CORS_ORIGINS: process.env.CORS_ORIGINS || "http://localhost:5173",
      LOG_LEVEL: process.env.LOG_LEVEL,
      RATE_LIMIT_WINDOW_MS: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
      RATE_LIMIT_AUTH_MAX: Number(process.env.RATE_LIMIT_AUTH_MAX) || 20,
      corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS),
    };
  },
};
