import api from "../api/axios";

export const getNotifications = async () => {
  const res = await api.get("/notifications");
  return res.data;
};
