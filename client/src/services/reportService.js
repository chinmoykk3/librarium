import api from "../api/axios";

export const getReports = async () => {
  const res = await api.get("/reports");
  return res;
};
