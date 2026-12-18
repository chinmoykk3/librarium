import api, { v1Api, unwrapData } from "../api/axios";
import { downloadBlobPostFromApi } from "./downloadHelper";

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

// Phase 1: Physical Copies, Barcodes, Public OPAC, ISBN Lookup & Bulk Import
export const getBookCopies = async (bookId) => {
  const res = await v1Api.get(`/books/${bookId}/copies`);
  return unwrapData(res);
};

export const addBookCopy = async (bookId, data) => {
  const res = await v1Api.post(`/books/${bookId}/copies`, data);
  return unwrapData(res);
};

export const updateBookCopy = async (copyId, data) => {
  const res = await v1Api.patch(`/copies/${copyId}`, data);
  return unwrapData(res);
};

export const getCopyByBarcode = async (barcode) => {
  const res = await v1Api.get(`/copies/barcode/${encodeURIComponent(barcode)}`);
  return unwrapData(res);
};

export const lookupBookByIsbn = async (isbn) => {
  const res = await v1Api.get(
    `/books/isbn-lookup/${encodeURIComponent(isbn)}`
  );
  return unwrapData(res);
};

export const bulkImportBooks = async ({ rows, csv, dryRun = false }) => {
  const res = await v1Api.post(
    "/books/import",
    { rows, csv, dryRun },
    { params: { dryRun: dryRun ? "true" : "false" } }
  );
  return unwrapData(res);
};

export const downloadCopyLabelsPdf = ({ book_id, copy_ids } = {}) => {
  const dateTag = new Date().toISOString().slice(0, 10);
  return downloadBlobPostFromApi(
    v1Api,
    "/copies/labels/pdf",
    { book_id, copy_ids },
    `Librarium_Barcode_Labels_${dateTag}.pdf`
  );
};

export const getOpacBooks = async (params = {}) => {
  const res = await v1Api.get("/opac/books", { params });
  return {
    items: res.data?.data ?? res.data ?? [],
    meta: res.data?.meta ?? null,
  };
};

export const getOpacBook = async (id) => {
  const res = await v1Api.get(`/opac/books/${encodeURIComponent(id)}`);
  return unwrapData(res);
};

export const getOpacCitation = async (id, format = "bibtex") => {
  const res = await v1Api.get(
    `/opac/books/${encodeURIComponent(id)}/citation`,
    { params: { format } }
  );
  return unwrapData(res);
};
