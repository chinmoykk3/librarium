const { AppError } = require("./errorHandler");

/**
 * Validates req.params, req.query, and/or req.body against Zod schemas.
 * @param {{ body?: import("zod").ZodType, query?: import("zod").ZodType, params?: import("zod").ZodType }} schemas
 */
const validate = (schemas = {}) => (req, res, next) => {
  const details = [];

  for (const target of ["params", "query", "body"]) {
    const schema = schemas[target];
    if (!schema) continue;

    const result = schema.safeParse(req[target]);
    if (!result.success) {
      for (const issue of result.error.issues) {
        details.push({
          location: target,
          field: issue.path.join(".") || target,
          message: issue.message,
        });
      }
    } else {
      req[target] = result.data;
    }
  }

  if (details.length > 0) {
    return next(
      new AppError(details[0]?.message || "Validation failed", 400, {
        code: "VALIDATION_ERROR",
        details,
      })
    );
  }

  return next();
};

module.exports = {
  validate,
};
