import api from "../api/axios";

export const getFines = async () => {
  const res = await api.get("/fines");
  return res.data;
};

export const payFine = async (id) => {
  const res = await api.put(`/fines/pay/${id}`);
  return res.data;
};
