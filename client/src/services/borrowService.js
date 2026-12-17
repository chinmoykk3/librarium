import api from "../api/axios";

export const getBorrowings = () => api.get("/borrowings");

export const issueBook = (data) => api.post("/borrowings/issue", data);

export const returnBook = (id) => api.put(`/borrowings/return/${id}`);

export const getBooks = () => api.get("/books");

export const getMembers = () => api.get("/members");
