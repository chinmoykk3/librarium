import api, { v1Api, unwrapData } from "../api/axios";

// Get activities
export const getActivities = async () => {
  const res = await api.get("/activity");
  return res.data;
};

// Add activity
export const addActivity = async (data) => {
  const res = await api.post("/activity", data);
  return res.data;
};

// Clear activities
export const clearActivities = async () => {
  const res = await api.delete("/activity");
  return res.data;
};

// Phase 1: Immutable Audit Logs
export const getAuditLogs = async (params = {}) => {
  const res = await v1Api.get("/audit-logs", { params });
  return {
    items: res.data?.data ?? res.data ?? [],
    meta: res.data?.meta ?? null,
  };
};

export const unwrapAuditLog = unwrapData;
