import api, { v1Api, unwrapData } from "../api/axios";

export const getSettings = async () => {
  const res = await api.get("/settings");
  return res.data;
};

export const updateSettings = async (data) => {
  const res = await api.put("/settings", data);
  return res.data;
};

// Phase 1: Branches, Holidays, Announcements & Staff User Roles
export const getBranches = async () => {
  const res = await v1Api.get("/branches");
  return unwrapData(res);
};

export const createBranch = async (data) => {
  const res = await v1Api.post("/branches", data);
  return unwrapData(res);
};

export const updateBranch = async (id, data) => {
  const res = await v1Api.patch(`/branches/${id}`, data);
  return unwrapData(res);
};

export const getHolidays = async (params = {}) => {
  const res = await v1Api.get("/holidays", { params });
  return unwrapData(res);
};

export const createHoliday = async (data) => {
  const res = await v1Api.post("/holidays", data);
  return unwrapData(res);
};

export const deleteHoliday = async (id) => {
  const res = await v1Api.delete(`/holidays/${id}`);
  return unwrapData(res);
};

export const getAnnouncements = async () => {
  const res = await v1Api.get("/announcements");
  return unwrapData(res);
};

export const getAllAnnouncements = async () => {
  const res = await v1Api.get("/announcements/all");
  return unwrapData(res);
};

export const createAnnouncement = async (data) => {
  const res = await v1Api.post("/announcements", data);
  return unwrapData(res);
};

export const updateAnnouncement = async (id, data) => {
  const res = await v1Api.patch(`/announcements/${id}`, data);
  return unwrapData(res);
};

export const deleteAnnouncement = async (id) => {
  const res = await v1Api.delete(`/announcements/${id}`);
  return unwrapData(res);
};

export const getAdminUsers = async () => {
  const res = await v1Api.get("/admin/users");
  return unwrapData(res);
};

export const createAdminUser = async (data) => {
  const res = await v1Api.post("/admin/users", data);
  return unwrapData(res);
};

export const updateAdminUserRole = async (id, role) => {
  const res = await v1Api.patch(`/admin/users/${id}/role`, { role });
  return unwrapData(res);
};
