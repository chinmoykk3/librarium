import api from "../api/axios";

export const getBooks = () => api.get("/books");

export const addBook = (data) =>
  api.post("/books", data, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

export const updateBook = (id, data) =>
  api.put(`/books/${id}`, data, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

export const deleteBook = (id) => api.delete(`/books/${id}`);
