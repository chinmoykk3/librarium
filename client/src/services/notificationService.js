import axios from "axios";

const API = "http://localhost:5000/api/notifications";

export const getNotifications = async () => {
  const res = await axios.get(API);
  return res.data;
};

export const addNotification = async (data) => {
  const res = await axios.post(API, data);
  return res.data;
};

export const markRead = async (id) => {
  const res = await axios.put(`${API}/${id}/read`);
  return res.data;
};

export const markAllRead = async () => {
  const res = await axios.put(`${API}/read/all`);
  return res.data;
};

export const deleteNotification = async (id) => {
  const res = await axios.delete(`${API}/${id}`);
  return res.data;
};

export const clearNotifications = async () => {
  const res = await axios.delete(API);
  return res.data;
};
