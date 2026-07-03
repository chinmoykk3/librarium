import axios from "axios";

const API = "http://localhost:5000/api/books";

export const getBooks = () => axios.get(API);

export const addBook = (data) =>
  axios.post(API, data, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

export const updateBook = (id, data) =>
  axios.put(`${API}/${id}`, data, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

export const deleteBook = (id) =>
  axios.delete(`${API}/${id}`);