import api from "../api/axios";

// Get activities
export const getActivities = async () => {
  const res = await api.get("/activity");
  return res.data;
};

// Add activity
export const addActivity = async (data) => {
  const res = await api.post("/activity", data);
  return res.data;
};

// Clear activities
export const clearActivities = async () => {
  const res = await api.delete("/activity");
  return res.data;
};
