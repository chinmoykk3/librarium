import api from "../api/axios";
const API = "http://localhost:5000/api/members";

export const getMembers = () => api.get(API);

export const getMember = (id) => api.get(`${API}/${id}`);

export const addMember = (data) => api.post(API, data);

export const updateMember = (id, data) => api.put(`${API}/${id}`, data);

export const deleteMember = (id) => api.delete(`${API}/${id}`);
