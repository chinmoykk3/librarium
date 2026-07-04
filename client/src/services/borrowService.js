import axios from "axios";

const API = "http://localhost:5000/api/borrowings";

export const getBorrowings = () => axios.get(API);

export const issueBook = (data) => axios.post(`${API}/issue`, data);

export const returnBook = (id) => axios.put(`${API}/return/${id}`);

// NEW
export const getBooks = () => axios.get("http://localhost:5000/api/books");

export const getMembers = () => axios.get("http://localhost:5000/api/members");
