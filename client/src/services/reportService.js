import api, { v1Api, unwrapData } from "../api/axios";
import { downloadBlobFromApi } from "./downloadHelper";

export const getReports = async () => {
  const res = await api.get("/reports");
  return res;
};

// Phase 1: Analytics, Cash Reconciliation, Receivables Aging & Server Exports
export const getAnalyticsSummary = async () => {
  const res = await v1Api.get("/reports/analytics/summary");
  return unwrapData(res);
};

export const getAnalyticsTurnover = async () => {
  const res = await v1Api.get("/reports/analytics/turnover");
  return unwrapData(res);
};

export const getAnalyticsDeadStock = async () => {
  const res = await v1Api.get("/reports/analytics/dead-stock");
  return unwrapData(res);
};

export const getAnalyticsReconciliation = async (params = {}) => {
  const res = await v1Api.get("/reports/analytics/reconciliation", { params });
  return unwrapData(res);
};

export const getAnalyticsAging = async () => {
  const res = await v1Api.get("/reports/analytics/aging");
  return unwrapData(res);
};

export const exportServerExcel = (type = "borrowings") => {
  const dateTag = new Date().toISOString().slice(0, 10);
  return downloadBlobFromApi(
    v1Api,
    "/reports/exports/excel",
    `Librarium_${type}_${dateTag}.xlsx`,
    { params: { type } }
  );
};

export const exportServerPdf = (type = "borrowings") => {
  const dateTag = new Date().toISOString().slice(0, 10);
  return downloadBlobFromApi(
    v1Api,
    "/reports/exports/pdf",
    `Librarium_${type}_${dateTag}.pdf`,
    { params: { type } }
  );
};
