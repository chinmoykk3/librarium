import { v1Api, unwrapData } from "../api/axios";

// Inter-Branch Transfers
export const getTransfers = async (params = {}) => {
  const res = await v1Api.get("/transfers", { params });
  return unwrapData(res);
};

export const createTransfer = async (data) => {
  const res = await v1Api.post("/transfers", data);
  return unwrapData(res);
};

export const dispatchTransfer = async (id, data = {}) => {
  const res = await v1Api.patch(`/transfers/${id}/dispatch`, data);
  return unwrapData(res);
};

export const receiveTransfer = async (id, data = {}) => {
  const res = await v1Api.patch(`/transfers/${id}/receive`, data);
  return unwrapData(res);
};

export const cancelTransfer = async (id, reason) => {
  const res = await v1Api.patch(`/transfers/${id}/cancel`, { reason });
  return unwrapData(res);
};

// Automation & Scheduled Jobs
export const getAutomationStatus = async () => {
  const res = await v1Api.get("/automation/status");
  return unwrapData(res);
};

export const runAutomationJob = async (jobName) => {
  const res = await v1Api.post(`/automation/jobs/${encodeURIComponent(jobName)}/run`);
  return unwrapData(res);
};

// Notification Templates & User Preferences
export const getNotificationTemplates = async () => {
  const res = await v1Api.get("/notification-templates");
  return unwrapData(res);
};

export const updateNotificationTemplate = async (id, data) => {
  const res = await v1Api.patch(`/notification-templates/${id}`, data);
  return unwrapData(res);
};

export const getMyNotificationPreferences = async () => {
  const res = await v1Api.get("/profile/notification-preferences");
  return unwrapData(res);
};

export const updateMyNotificationPreferences = async (data) => {
  const res = await v1Api.put("/profile/notification-preferences", data);
  return unwrapData(res);
};
