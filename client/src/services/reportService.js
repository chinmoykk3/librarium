import axios from "axios";

const API = "http://localhost:5000/api/reports";

export const getBooksReport = () => axios.get(`${API}/books`);

export const getMembersReport = () => axios.get(`${API}/members`);

export const getBorrowingsReport = () => axios.get(`${API}/borrowings`);
