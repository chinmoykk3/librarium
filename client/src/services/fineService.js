import api, { v1Api, unwrapData } from "../api/axios";
import { downloadBlobFromApi } from "./downloadHelper";

export const getFines = async () => {
  const res = await api.get("/fines");
  return res.data;
};

export const payFine = async (id) => {
  const res = await api.put(`/fines/pay/${id}`);
  return res.data;
};

// Phase 1: Fine Ledger, Waivers, Multi-method Payments & Receipt PDF
export const getV1Fines = async (params = {}) => {
  const res = await v1Api.get("/fines", { params });
  return unwrapData(res);
};

export const waiveFine = async (id, reason) => {
  const res = await v1Api.post(`/fines/${id}/waive`, { reason });
  return unwrapData(res);
};

export const recordFinePayment = async ({ fine_ids, method }) => {
  const res = await v1Api.post("/payments", { fine_ids, method });
  return unwrapData(res);
};

export const downloadPaymentReceiptPdf = (paymentId, receiptNo) =>
  downloadBlobFromApi(
    v1Api,
    `/payments/${paymentId}/receipt/pdf`,
    `Receipt_${receiptNo || paymentId}.pdf`
  );

export const createOnlineOrder = async ({ fine_ids, provider = "RAZORPAY" }) => {
  const res = await v1Api.post("/payments/online/order", { fine_ids, provider });
  return unwrapData(res);
};

export const completeTestOnlineOrder = async (order_id) => {
  const res = await v1Api.post("/payments/online/test-complete", { order_id });
  return unwrapData(res);
};
