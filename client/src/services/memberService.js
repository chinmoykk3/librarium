import api, { v1Api, unwrapData } from "../api/axios";
import { downloadBlobFromApi } from "./downloadHelper";

export const getMembers = () => api.get("/members");

export const getMember = (id) => api.get(`/members/${id}`);

export const addMember = (data) => api.post("/members", data);

export const updateMember = (id, data) => api.put(`/members/${id}`, data);

export const deleteMember = (id) => api.delete(`/members/${id}`);

export const getMyMemberProfile = async () => {
  const res = await v1Api.get("/members/me");
  return unwrapData(res);
};

// Phase 1: Membership Tiers, Blocks & Official PDF Documents
export const getV1Members = async (params = {}) => {
  const res = await v1Api.get("/members", { params });
  return unwrapData(res);
};

export const addMemberV1 = async (data) => {
  const res = await v1Api.post("/members", data);
  return unwrapData(res);
};

export const updateMemberV1 = async (id, data) => {
  const res = await v1Api.patch(`/members/${id}`, data);
  return unwrapData(res);
};

export const getMembershipTiers = async () => {
  const res = await v1Api.get("/membership-tiers");
  return unwrapData(res);
};

export const createMembershipTier = async (data) => {
  const res = await v1Api.post("/membership-tiers", data);
  return unwrapData(res);
};

export const updateMembershipTier = async (id, data) => {
  const res = await v1Api.patch(`/membership-tiers/${id}`, data);
  return unwrapData(res);
};

export const blockMember = async (id, reason) => {
  const res = await v1Api.post(`/members/${id}/blocks`, { reason });
  return unwrapData(res);
};

export const unblockMember = async (id) => {
  const res = await v1Api.delete(`/members/${id}/blocks`);
  return unwrapData(res);
};

export const bulkImportMembers = async ({ rows, csv, dryRun = false }) => {
  const res = await v1Api.post(
    "/members/import",
    { rows, csv, dryRun },
    { params: { dryRun: dryRun ? "true" : "false" } }
  );
  return unwrapData(res);
};

export const listAllMemberCards = async (params = {}) => {
  const res = await v1Api.get("/members/cards", { params });
  return unwrapData(res);
};

export const getMemberCards = async (id) => {
  const res = await v1Api.get(`/members/${id}/cards`);
  return unwrapData(res);
};

export const issueMemberCard = async (id, data = {}) => {
  const res = await v1Api.post(`/members/${id}/cards`, data);
  return unwrapData(res);
};

export const revokeMemberCard = async (cardId, data = {}) => {
  const res = await v1Api.patch(`/members/cards/${cardId}/revoke`, data);
  return unwrapData(res);
};

export const scanMemberCard = async (code) => {
  const res = await v1Api.get(`/members/scan/${encodeURIComponent(String(code).trim())}`);
  return unwrapData(res);
};

export const downloadMemberCardPdf = (id, memberCode, cardId = null) =>
  downloadBlobFromApi(
    v1Api,
    `/members/${id}/card/pdf${cardId ? `?cardId=${encodeURIComponent(cardId)}` : ""}`,
    `Library_ID_Card_${memberCode || id}.pdf`
  );

export const downloadBatchCardsPdf = (payload = {}) =>
  downloadBlobFromApi(
    v1Api,
    "/members/cards/labels/pdf",
    `Patron_ID_Cards_Sheet_${new Date().toISOString().slice(0, 10)}.pdf`,
    { method: "post", data: payload }
  );

export const downloadMemberClearancePdf = (id, memberCode) =>
  downloadBlobFromApi(
    v1Api,
    `/members/${id}/clearance/pdf`,
    `No_Dues_Clearance_${memberCode || id}.pdf`
  );
