/**
 * Role-based authorization middleware. Requires authenticate to have set req.user.
 * @param {...(string|string[])} allowedRoles
 */
const authorize = (...allowedRoles) => {
  const roles = allowedRoles.flat();

  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      const message =
        roles.length === 1 && roles[0] === "Admin"
          ? "Admin access required"
          : "Insufficient permissions";

      return res.status(403).json({ message });
    }

    return next();
  };
};

module.exports = {
  authorize,
};
