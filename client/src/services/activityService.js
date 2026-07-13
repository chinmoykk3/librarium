import api from "./api";

export const getActivity = async () => {
  const res = await api.get("/activity");
  return res.data;
};
