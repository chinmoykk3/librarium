import api from "../api/axios";

export const getNotifications = async () => {
  const res = await api.get("/notifications");
  return res.data;
};

export const addNotification = async (data) => {
  const res = await api.post("/notifications", data);
  return res.data;
};

export const markRead = async (id) => {
  const res = await api.put(`/notifications/${id}/read`);
  return res.data;
};

export const markAllRead = async () => {
  const res = await api.put("/notifications/read/all");
  return res.data;
};

export const deleteNotification = async (id) => {
  const res = await api.delete(`/notifications/${id}`);
  return res.data;
};

export const clearNotifications = async () => {
  const res = await api.delete("/notifications");
  return res.data;
};
