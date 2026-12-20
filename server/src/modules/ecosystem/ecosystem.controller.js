const svc = require("./ecosystem.service");
const { formatPrometheusMetrics } = require("../../middleware/metrics");
const { sendSuccess } = require("../../utils/apiResponse");

function getActor(req) {
  return {
    userId: req.user?.id ?? null,
    role: req.user?.role ?? null,
    ipAddress: req.ip ?? null,
    requestId: req.id ?? null,
  };
}

exports.getPrometheusMetrics = (_req, res) => {
  res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  return res.status(200).end(formatPrometheusMetrics());
};

exports.getTelemetry = async (_req, res, next) => {
  try {
    return sendSuccess(res, await svc.getTelemetrySnapshot());
  } catch (err) {
    return next(err);
  }
};

exports.getSsoProviders = async (_req, res, next) => {
  try {
    return sendSuccess(res, await svc.listSsoProviders());
  } catch (err) {
    return next(err);
  }
};

exports.createSsoProvider = async (req, res, next) => {
  try {
    return sendSuccess(res, await svc.createSsoProvider(req.body, getActor(req)), 201);
  } catch (err) {
    return next(err);
  }
};

exports.toggleSsoProvider = async (req, res, next) => {
  try {
    return sendSuccess(
      res,
      await svc.toggleSsoProvider(req.params.id, req.body, getActor(req))
    );
  } catch (err) {
    return next(err);
  }
};

exports.getWebhooks = async (_req, res, next) => {
  try {
    return sendSuccess(res, await svc.listWebhooks());
  } catch (err) {
    return next(err);
  }
};

exports.createWebhook = async (req, res, next) => {
  try {
    return sendSuccess(res, await svc.createWebhook(req.body, getActor(req)), 201);
  } catch (err) {
    return next(err);
  }
};

exports.toggleWebhook = async (req, res, next) => {
  try {
    return sendSuccess(
      res,
      await svc.toggleWebhook(req.params.id, req.body, getActor(req))
    );
  } catch (err) {
    return next(err);
  }
};

exports.deleteWebhook = async (req, res, next) => {
  try {
    return sendSuccess(res, await svc.deleteWebhook(req.params.id, getActor(req)));
  } catch (err) {
    return next(err);
  }
};

exports.testWebhook = async (req, res, next) => {
  try {
    return sendSuccess(res, await svc.testWebhook(req.params.id));
  } catch (err) {
    return next(err);
  }
};

exports.exportDublinCore = async (_req, res, next) => {
  try {
    const xml = await svc.exportDublinCoreXml();
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="librarium-dublin-core.xml"'
    );
    return res.status(200).send(xml);
  } catch (err) {
    return next(err);
  }
};

exports.exportMarc21 = async (_req, res, next) => {
  try {
    const records = await svc.exportMarc21Json();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="librarium-marc21.json"'
    );
    return res.status(200).send(JSON.stringify(records, null, 2));
  } catch (err) {
    return next(err);
  }
};

exports.importCatalogStandards = async (req, res, next) => {
  try {
    return sendSuccess(
      res,
      await svc.importCatalogStandards(req.body, getActor(req)),
      201
    );
  } catch (err) {
    return next(err);
  }
};

exports.processSip2Message = async (req, res, next) => {
  try {
    return sendSuccess(
      res,
      await svc.processSip2Message(req.body?.message, getActor(req))
    );
  } catch (err) {
    return next(err);
  }
};

exports.getComplianceRequests = async (_req, res, next) => {
  try {
    return sendSuccess(res, await svc.listComplianceRequests());
  } catch (err) {
    return next(err);
  }
};

exports.exportMemberCompliance = async (req, res, next) => {
  try {
    return sendSuccess(
      res,
      await svc.exportMemberComplianceBundle(req.params.id, getActor(req))
    );
  } catch (err) {
    return next(err);
  }
};

exports.anonymizeMember = async (req, res, next) => {
  try {
    return sendSuccess(
      res,
      await svc.anonymizeMember(req.params.id, req.body, getActor(req))
    );
  } catch (err) {
    return next(err);
  }
};

exports.smartSearch = async (req, res, next) => {
  try {
    return sendSuccess(res, await svc.smartSearchCatalog(req.query.q));
  } catch (err) {
    return next(err);
  }
};

exports.parseOcrIsbns = async (req, res, next) => {
  try {
    return sendSuccess(res, await svc.parseOcrIsbns(req.body?.raw_text));
  } catch (err) {
    return next(err);
  }
};

exports.getDemandForecast = async (_req, res, next) => {
  try {
    return sendSuccess(res, await svc.getDemandForecast());
  } catch (err) {
    return next(err);
  }
};
