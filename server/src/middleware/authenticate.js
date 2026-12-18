const jwt = require("jsonwebtoken");
const { getPermissionsForRole } = require("./authorize");

/**
 * Verifies Bearer JWT using JWT_ACCESS_SECRET or JWT_SECRET,
 * resolves role permissions, and attaches claims to req.user.
 */
const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || typeof authHeader !== "string") {
    return res.status(401).json({
      success: false,
      message: "Access denied. No token provided.",
    });
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || !parts[1]) {
    return res.status(401).json({
      success: false,
      message: "Invalid authorization header format.",
    });
  }

  const token = parts[1];
  const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({
      success: false,
      message: "Server authentication configuration error.",
    });
  }

  try {
    const decoded = jwt.verify(token, secret);
    const rolePermissions = getPermissionsForRole(decoded.role);
    const tokenPermissions = Array.isArray(decoded.permissions)
      ? decoded.permissions
      : [];
    const mergedPermissions = Array.from(
      new Set([...rolePermissions, ...tokenPermissions])
    );

    req.user = {
      ...decoded,
      permissions: mergedPermissions,
    };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token.",
    });
  }
};

module.exports = {
  authenticate,
};
