const express = require("express");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const ctrl = require("./ecosystem.controller");

const router = express.Router();

// Observability & Telemetry
router.get("/metrics", ctrl.getPrometheusMetrics);
router.get(
  "/ecosystem/telemetry",
  authenticate,
  authorize("telemetry:read"),
  ctrl.getTelemetry
);

// SSO Providers Admin
router.get(
  "/ecosystem/sso-providers",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.getSsoProviders
);
router.post(
  "/ecosystem/sso-providers",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.createSsoProvider
);
router.patch(
  "/ecosystem/sso-providers/:id/toggle",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.toggleSsoProvider
);

// Outbound Signed Webhooks
router.get(
  "/ecosystem/webhooks",
  authenticate,
  authorize("ecosystem:read"),
  ctrl.getWebhooks
);
router.post(
  "/ecosystem/webhooks",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.createWebhook
);
router.patch(
  "/ecosystem/webhooks/:id/toggle",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.toggleWebhook
);
router.delete(
  "/ecosystem/webhooks/:id",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.deleteWebhook
);
router.post(
  "/ecosystem/webhooks/:id/test",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.testWebhook
);

// MARC21 & Dublin Core Catalog Standards
router.get(
  "/ecosystem/catalog/export/dublin-core",
  authenticate,
  authorize("ecosystem:read"),
  ctrl.exportDublinCore
);
router.get(
  "/ecosystem/catalog/export/marc21",
  authenticate,
  authorize("ecosystem:read"),
  ctrl.exportMarc21
);
router.post(
  "/ecosystem/catalog/import/standards",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.importCatalogStandards
);

// SIP2 Self-Check Kiosk Adapter
router.post(
  "/ecosystem/sip2/message",
  authenticate,
  authorize("ecosystem:manage"),
  ctrl.processSip2Message
);

// DPDP / GDPR Member Compliance
router.get(
  "/compliance/requests",
  authenticate,
  authorize("compliance:read"),
  ctrl.getComplianceRequests
);
router.get(
  "/compliance/members/:id/export",
  authenticate,
  authorize("compliance:read"),
  ctrl.exportMemberCompliance
);
router.post(
  "/compliance/members/:id/anonymize",
  authenticate,
  authorize("compliance:manage"),
  ctrl.anonymizeMember
);

// Smart Search, OCR ISBN Extractor & Demand Forecasting
router.get("/ecosystem/search/smart", ctrl.smartSearch);
router.post("/ecosystem/ocr/isbn-parse", authenticate, ctrl.parseOcrIsbns);
router.get(
  "/ecosystem/forecasting/demand",
  authenticate,
  authorize("ecosystem:read"),
  ctrl.getDemandForecast
);

module.exports = router;
