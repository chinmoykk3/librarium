const ROLE_ALIASES = {
  ADMIN: "SUPER_ADMIN",
  SUPER_ADMIN: "SUPER_ADMIN",
  LIBRARIAN: "LIBRARIAN",
  ASSISTANT: "ASSISTANT",
  FACULTY: "FACULTY",
  STUDENT: "STUDENT",
  PUBLIC: "PUBLIC",
};

const ROLE_PERMISSIONS = {
  SUPER_ADMIN: ["*"],
  ADMIN: ["*"],
  LIBRARIAN: [
    "catalog:read",
    "catalog:create",
    "catalog:update",
    "catalog:delete",
    "catalog:import",
    "inventory:read",
    "inventory:create",
    "inventory:update",
    "inventory:delete",
    "inventory:audit",
    "members:read",
    "members:create",
    "members:update",
    "members:delete",
    "members:block",
    "members:clearance",
    "members:import",
    "circulation:read",
    "circulation:issue",
    "circulation:return",
    "circulation:renew",
    "circulation:manage",
    "transfers:read",
    "transfers:create",
    "transfers:manage",
    "reservations:read",
    "reservations:create",
    "reservations:cancel",
    "fines:read",
    "fines:collect",
    "fines:waive",
    "reports:read",
    "reports:export",
    "settings:read",
    "settings:write",
    "automation:read",
    "automation:run",
    "acquisitions:read",
    "acquisitions:create",
    "acquisitions:approve",
    "acquisitions:receive",
    "spaces:read",
    "spaces:book",
    "spaces:manage",
    "events:read",
    "events:rsvp",
    "events:manage",
    "digital:read",
    "digital:manage",
    "audit:read",
    "notifications:read",
    "notifications:write",
    "ecosystem:read",
    "ecosystem:manage",
    "compliance:read",
    "compliance:manage",
    "telemetry:read",
  ],
  ASSISTANT: [
    "catalog:read",
    "catalog:create",
    "catalog:update",
    "inventory:read",
    "inventory:create",
    "inventory:update",
    "inventory:audit",
    "members:read",
    "members:create",
    "circulation:read",
    "circulation:issue",
    "circulation:return",
    "circulation:renew",
    "transfers:read",
    "transfers:create",
    "reservations:read",
    "spaces:read",
    "spaces:book",
    "spaces:manage",
    "events:read",
    "events:rsvp",
    "digital:read",
    "fines:read",
    "fines:collect",
    "reports:read",
    "settings:read",
    "notifications:read",
  ],
  FACULTY: [
    "catalog:read",
    "inventory:read",
    "circulation:read",
    "circulation:renew",
    "transfers:read",
    "transfers:create",
    "reservations:read",
    "spaces:read",
    "spaces:book",
    "spaces:manage",
    "events:read",
    "events:rsvp",
    "digital:read",
    "reservations:create",
    "reservations:cancel",
    "fines:read",
    "reports:read",
    "spaces:read",
    "spaces:book",
    "events:read",
    "events:rsvp",
    "digital:read",
    "notifications:read",
  ],
  STUDENT: [
    "catalog:read",
    "inventory:read",
    "circulation:read",
    "circulation:renew",
    "transfers:read",
    "transfers:create",
    "reservations:read",
    "spaces:read",
    "spaces:book",
    "spaces:manage",
    "events:read",
    "events:rsvp",
    "digital:read",
    "reservations:create",
    "reservations:cancel",
    "fines:read",
    "reports:read",
    "spaces:read",
    "spaces:book",
    "events:read",
    "events:rsvp",
    "digital:read",
    "notifications:read",
  ],
  PUBLIC: ["catalog:read"],
};

function normalizeRole(role) {
  if (!role || typeof role !== "string") return "";
  const upper = role.trim().toUpperCase();
  return ROLE_ALIASES[upper] || upper;
}

function getPermissionsForRole(role) {
  if (!role || typeof role !== "string") return [];
  const upper = role.trim().toUpperCase();
  const canonical = normalizeRole(role);
  const list = ROLE_PERMISSIONS[upper] || ROLE_PERMISSIONS[canonical] || [];
  return [...list];
}

function permissionMatches(grantedPermissions, requiredPermission) {
  if (grantedPermissions.includes("*")) {
    return true;
  }
  if (grantedPermissions.includes(requiredPermission)) {
    return true;
  }
  const [resource] = requiredPermission.split(":");
  if (resource && grantedPermissions.includes(`${resource}:*`)) {
    return true;
  }
  return false;
}

function roleMatches(userRole, requiredRole) {
  if (!userRole || !requiredRole) return false;
  if (userRole === requiredRole) return true;
  const normalizedUser = normalizeRole(userRole);
  const normalizedReq = normalizeRole(requiredRole);
  return normalizedUser !== "" && normalizedUser === normalizedReq;
}

function hasAuthorization(user, requirements) {
  if (!user) return false;
  if (!requirements || requirements.length === 0) return true;

  const userRole = typeof user.role === "string" ? user.role : "";
  const extraRoles = Array.isArray(user.roles) ? user.roles : [];
  const allUserRoles = [userRole, ...extraRoles].filter(Boolean);

  const granted = new Set();
  for (const r of allUserRoles) {
    for (const perm of getPermissionsForRole(r)) {
      granted.add(perm);
    }
  }
  if (Array.isArray(user.permissions)) {
    for (const perm of user.permissions) {
      if (typeof perm === "string" && perm.trim()) {
        granted.add(perm.trim());
      }
    }
  }
  const grantedPermissions = Array.from(granted);

  return requirements.some((reqItem) => {
    if (typeof reqItem !== "string" || !reqItem.trim()) return false;
    const item = reqItem.trim();
    if (item.includes(":")) {
      return permissionMatches(grantedPermissions, item);
    }
    return allUserRoles.some((r) => roleMatches(r, item));
  });
}

/**
 * Role- and permission-based authorization middleware. Requires authenticate to have set req.user.
 * Accepts role names (e.g. "Admin", "SUPER_ADMIN", "LIBRARIAN") and/or
 * granular permissions (e.g. "catalog:create", "fines:waive").
 *
 * @param {...(string|string[])} allowedRolesOrPermissions
 */
const authorize = (...allowedRolesOrPermissions) => {
  const requirements = allowedRolesOrPermissions.flat().filter(Boolean);

  return (req, res, next) => {
    if (!hasAuthorization(req.user, requirements)) {
      const message =
        requirements.length === 1 && requirements[0] === "Admin"
          ? "Admin access required"
          : "Insufficient permissions";

      return res.status(403).json({
        success: false,
        message,
        error: {
          code: "FORBIDDEN",
          message,
        },
      });
    }

    return next();
  };
};

module.exports = {
  authorize,
  ROLE_PERMISSIONS,
  normalizeRole,
  getPermissionsForRole,
  hasAuthorization,
};
