import axios from "axios";

const API = "http://localhost:5000/api/activity";

// Get activities
export const getActivities = async () => {
  const res = await axios.get(API);
  return res.data;
};

// Add activity
export const addActivity = async (data) => {
  const res = await axios.post(API, data);
  return res.data;
};

// Clear activities
export const clearActivities = async () => {
  const res = await axios.delete(API);
  return res.data;
};
