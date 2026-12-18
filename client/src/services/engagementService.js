import { v1Api, unwrapData } from "../api/axios";

// Acquisitions / Book Suggestions
export const getAcquisitionRequests = async () => {
  const res = await v1Api.get("/acquisition-requests");
  return unwrapData(res);
};

export const createAcquisitionRequest = async (data) => {
  const res = await v1Api.post("/acquisition-requests", data);
  return unwrapData(res);
};

export const voteAcquisitionRequest = async (id) => {
  const res = await v1Api.post(`/acquisition-requests/${id}/vote`);
  return unwrapData(res);
};

export const updateAcquisitionRequest = async (id, data) => {
  const res = await v1Api.patch(`/acquisition-requests/${id}`, data);
  return unwrapData(res);
};

// Patron Book Reviews
export const getOpacBookReviews = async (bookId) => {
  const res = await v1Api.get(
    `/opac/books/${encodeURIComponent(bookId)}/reviews`
  );
  return unwrapData(res);
};

export const createBookReview = async (bookId, data) => {
  const res = await v1Api.post(`/books/${bookId}/reviews`, data);
  return unwrapData(res);
};

export const moderateBookReview = async (reviewId, status) => {
  const res = await v1Api.patch(`/reviews/${reviewId}`, { status });
  return unwrapData(res);
};

// Physical Shelf Stocktake Audits
export const getInventoryAudits = async () => {
  const res = await v1Api.get("/inventory-audits");
  return unwrapData(res);
};

export const createInventoryAudit = async (data) => {
  const res = await v1Api.post("/inventory-audits", data);
  return unwrapData(res);
};

export const scanInventoryAudit = async (auditId, barcode) => {
  const res = await v1Api.post(`/inventory-audits/${auditId}/scan`, {
    barcode,
  });
  return unwrapData(res);
};

export const completeInventoryAudit = async (auditId) => {
  const res = await v1Api.post(`/inventory-audits/${auditId}/complete`);
  return unwrapData(res);
};

export const getInventoryAuditReport = async (auditId) => {
  const res = await v1Api.get(`/inventory-audits/${auditId}/report`);
  return unwrapData(res);
};
