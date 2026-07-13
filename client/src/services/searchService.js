import api from "./api";

export const globalSearch = async (keyword) => {
  const res = await api.get(`/search?q=${keyword}`);
  return res.data;
};
