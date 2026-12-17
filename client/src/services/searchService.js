import api from "../api/axios";

export const globalSearch = async (keyword) => {
  const res = await api.get("/search", { params: { q: keyword } });
  return res.data;
};
