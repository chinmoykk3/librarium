export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

export const API_ORIGIN = API_BASE_URL.replace(/\/api$/, "");

export const APP_ORIGIN = (
  import.meta.env.VITE_PUBLIC_URL ||
  (typeof window !== "undefined"
    ? window.location.origin
    : "http://localhost:5173")
).replace(/\/+$/, "");

export function getUploadUrl(filename) {
  if (!filename) return null;
  if (/^https?:\/\//i.test(filename)) return filename;
  const clean = String(filename).replace(/^\/+/, "");
  return `${API_ORIGIN}/uploads/${clean}`;
}

export function getPublicBookUrl(id) {
  return `${APP_ORIGIN}/book/${id}`;
}
