import axios from "axios";
import { API_BASE_URL, API_ORIGIN } from "../utils/env";

export const V1_API_BASE_URL = `${API_ORIGIN}/api/v1`;

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

export const v1Api = axios.create({
  baseURL: V1_API_BASE_URL,
  withCredentials: true,
});

export function unwrapData(response) {
  const payload = response?.data;
  if (payload && typeof payload === "object" && "data" in payload) {
    return payload.data;
  }
  return payload;
}

export function extractErrorMessage(err, fallback = "Request failed") {
  return (
    err?.parsedMessage ||
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

let refreshPromise = null;

function isAuthBypassUrl(url = "") {
  return (
    url.includes("/auth/login") ||
    url.includes("/auth/register") ||
    url.includes("/auth/refresh")
  );
}

function isPublicPath() {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname;
  return path === "/" || path === "/opac" || path.startsWith("/book/");
}

async function requestAccessTokenRefresh() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(
        `${V1_API_BASE_URL}/auth/refresh`,
        {},
        { withCredentials: true }
      )
      .then((res) => {
        const data = res?.data?.data ?? res?.data;
        const nextToken = data?.token || data?.accessToken;
        if (!nextToken) {
          throw new Error("No access token returned from refresh");
        }
        localStorage.setItem("token", nextToken);
        if (data?.user) {
          localStorage.setItem("user", JSON.stringify(data.user));
        }
        return nextToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function attachInterceptors(instance) {
  instance.interceptors.request.use(
    (config) => {
      const token = localStorage.getItem("token");
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  instance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const status = error?.response?.status;
      const originalRequest = error?.config;

      if (
        status === 401 &&
        originalRequest &&
        !originalRequest._retry &&
        !isAuthBypassUrl(originalRequest.url || "")
      ) {
        originalRequest._retry = true;
        try {
          const nextToken = await requestAccessTokenRefresh();
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${nextToken}`;
          return instance(originalRequest);
        } catch {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          if (typeof window !== "undefined" && !isPublicPath()) {
            window.location.href = "/";
          }
        }
      } else if (status === 401 && !isAuthBypassUrl(originalRequest?.url || "")) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        if (typeof window !== "undefined" && !isPublicPath()) {
          window.location.href = "/";
        }
      }

      return Promise.reject(error);
    }
  );
}

attachInterceptors(api);
attachInterceptors(v1Api);

export default api;
