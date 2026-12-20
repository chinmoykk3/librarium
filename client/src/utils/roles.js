const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);
const STAFF_ROLES = new Set(["ADMIN", "SUPER_ADMIN", "LIBRARIAN", "ASSISTANT"]);

export function normalizeRole(role) {
  return String(role || "").trim().toUpperCase();
}

export function isAdminUser(user) {
  return ADMIN_ROLES.has(normalizeRole(user?.role));
}

export function isStaffUser(user) {
  return STAFF_ROLES.has(normalizeRole(user?.role));
}

export function getStoredUser(authUser) {
  if (authUser) return authUser;
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
