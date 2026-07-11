import api from "../api/axios";
const API = "http://localhost:5000/api/borrowings";

export const getBorrowings = () => api.get(API);

export const issueBook = (data) => api.post(`${API}/issue`, data);

export const returnBook = (id) => api.put(`${API}/return/${id}`);

// NEW
export const getBooks = () => api.get("http://localhost:5000/api/books");

export const getMembers = () => api.get("http://localhost:5000/api/members");
