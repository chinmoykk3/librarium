import { v1Api, unwrapData } from "../api/axios";
import { downloadBlobFromApi } from "./downloadHelper";

// Auth MFA & Public SSO
export const getMfaStatus = async () =>
  unwrapData(await v1Api.get("/auth/mfa/status"));

export const setupMfa = async () =>
  unwrapData(await v1Api.post("/auth/mfa/setup"));

export const verifyMfa = async (code) =>
  unwrapData(await v1Api.post("/auth/mfa/verify", { code }));

export const disableMfa = async (code) =>
  unwrapData(await v1Api.post("/auth/mfa/disable", { code }));

export const getPublicSsoProviders = async () =>
  unwrapData(await v1Api.get("/auth/sso/providers"));

// Telemetry & SSO Providers Admin
export const getTelemetry = async () =>
  unwrapData(await v1Api.get("/ecosystem/telemetry"));

export const getSsoProviders = async () =>
  unwrapData(await v1Api.get("/ecosystem/sso-providers"));

export const createSsoProvider = async (data) =>
  unwrapData(await v1Api.post("/ecosystem/sso-providers", data));

export const toggleSsoProvider = async (id) =>
  unwrapData(await v1Api.patch(`/ecosystem/sso-providers/${id}/toggle`));

// Outbound Webhooks
export const getWebhooks = async () =>
  unwrapData(await v1Api.get("/ecosystem/webhooks"));

export const createWebhook = async (data) =>
  unwrapData(await v1Api.post("/ecosystem/webhooks", data));

export const toggleWebhook = async (id) =>
  unwrapData(await v1Api.patch(`/ecosystem/webhooks/${id}/toggle`));

export const deleteWebhook = async (id) =>
  unwrapData(await v1Api.delete(`/ecosystem/webhooks/${id}`));

export const testWebhook = async (id) =>
  unwrapData(await v1Api.post(`/ecosystem/webhooks/${id}/test`));

// Standards (Dublin Core / MARC21) & SIP2 Kiosk Adapter
export const exportDublinCore = () =>
  downloadBlobFromApi(
    v1Api,
    "/ecosystem/catalog/export/dublin-core",
    "librarium-dublin-core.xml"
  );

export const exportMarc21 = async () => {
  const fallbackFilename = "librarium-marc21.json";
  try {
    const response = await v1Api.get("/ecosystem/catalog/export/marc21", {
      responseType: "blob",
    });
    const disposition = response.headers?.["content-disposition"] || "";
    const contentType = response.headers?.["content-type"] || "application/json";
    const blob =
      response.data instanceof Blob
        ? response.data
        : new Blob([JSON.stringify(response.data)], { type: contentType });

    // If server returned an API JSON error envelope instead of an attachment, surface its message
    if (!disposition && contentType.includes("application/json")) {
      const text = await blob.text();
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
      if (parsed && !Array.isArray(parsed) && parsed.success === false) {
        const message =
          parsed?.error?.message ||
          parsed?.message ||
          "Unable to export MARC21 catalog";
        const err = new Error(message);
        err.parsedMessage = message;
        throw err;
      }
    }

    const match = /filename="?([^";\n]+)"?/i.exec(disposition);
    const filename = match?.[1]?.trim() || fallbackFilename;
    const objectUrl = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(objectUrl);
    return filename;
  } catch (err) {
    if (err?.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text();
        const parsed = JSON.parse(text);
        err.parsedMessage =
          parsed?.error?.message || parsed?.message || err.message;
      } catch {
        // Ignore non-JSON error blob
      }
    }
    throw err;
  }
};

export const importCatalogStandards = async ({ format, payload }) =>
  unwrapData(
    await v1Api.post("/ecosystem/catalog/import/standards", { format, payload })
  );

export const sendSip2Message = async (message) =>
  unwrapData(await v1Api.post("/ecosystem/sip2/message", { message }));

// DPDP / GDPR Compliance
export const getComplianceRequests = async () =>
  unwrapData(await v1Api.get("/compliance/requests"));

export const exportMemberComplianceData = async (memberId) =>
  unwrapData(await v1Api.get(`/compliance/members/${memberId}/export`));

export const anonymizeMemberPii = async (memberId, notes = "") =>
  unwrapData(
    await v1Api.post(`/compliance/members/${memberId}/anonymize`, { notes })
  );

// Smart Search, OCR ISBN Extractor & Demand Forecasting
export const smartSearchBooks = async (query) =>
  unwrapData(
    await v1Api.get("/ecosystem/search/smart", { params: { q: query } })
  );

export const parseOcrIsbn = async (rawText) =>
  unwrapData(
    await v1Api.post("/ecosystem/ocr/isbn-parse", { raw_text: rawText })
  );

export const getDemandForecast = async () =>
  unwrapData(await v1Api.get("/ecosystem/forecasting/demand"));
