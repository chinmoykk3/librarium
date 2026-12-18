import api, { v1Api, unwrapData } from "../api/axios";

export const getBorrowings = () => api.get("/borrowings");

export const issueBook = (data) => api.post("/borrowings/issue", data);

export const returnBook = (id) => api.put(`/borrowings/return/${id}`);

export const getBooks = () => api.get("/books");

export const getMembers = () => api.get("/members");

// Phase 1: Barcode Checkout, Condition-aware Return, Renewals, Overdue Reminders & Reservations
export const getV1Borrowings = async (params = {}) => {
  const res = await v1Api.get("/borrowings", { params });
  return {
    items: res.data?.data ?? res.data ?? [],
    meta: res.data?.meta ?? null,
  };
};

export const issueBookV1 = async (data) => {
  const res = await v1Api.post("/borrowings/issue", data);
  return unwrapData(res);
};

export const returnBookV1 = async (id, data = {}) => {
  const res = await v1Api.post(`/borrowings/${id}/return`, data);
  return unwrapData(res);
};

export const renewBorrowing = async (id) => {
  const res = await v1Api.post(`/borrowings/${id}/renew`);
  return unwrapData(res);
};

export const markBorrowingLost = async (id) => {
  const res = await v1Api.post(`/borrowings/${id}/mark-lost`);
  return unwrapData(res);
};

export const triggerOverdueReminders = async () => {
  const res = await v1Api.post("/borrowings/overdue-reminders");
  return unwrapData(res);
};

export const getReservations = async (params = {}) => {
  const res = await v1Api.get("/reservations", { params });
  return unwrapData(res);
};

export const createReservation = async (data) => {
  const res = await v1Api.post("/reservations", data);
  return unwrapData(res);
};

export const cancelReservation = async (id) => {
  const res = await v1Api.delete(`/reservations/${id}`);
  return unwrapData(res);
};
