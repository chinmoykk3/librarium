const { sendSuccess, sendPaginated } = require("../../utils/apiResponse");
const engagementService = require("./engagement.service");

/**
 * Extracts actor and request metadata for audit logging.
 * @param {import("express").Request} req
 */
function buildAuditContext(req) {
  return {
    actorUserId: req.user?.id ?? null,
    actorRole: req.user?.role ?? null,
    ipAddress: req.ip || null,
    requestId: req.id || null,
  };
}

async function listAcquisitionRequests(req, res, next) {
  try {
    const result = await engagementService.listAcquisitionRequests(
      req.user.id,
      req.query
    );
    return sendPaginated(res, result.items, result.pagination);
  } catch (err) {
    return next(err);
  }
}

async function createAcquisitionRequest(req, res, next) {
  try {
    const created = await engagementService.createAcquisitionRequest(
      req.body,
      buildAuditContext(req)
    );
    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
}

async function toggleAcquisitionVote(req, res, next) {
  try {
    const result = await engagementService.toggleAcquisitionVote(
      req.params.id,
      req.user.id
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
}

async function updateAcquisitionRequestStatus(req, res, next) {
  try {
    const updated = await engagementService.updateAcquisitionRequestStatus(
      req.params.id,
      req.body,
      buildAuditContext(req)
    );
    return sendSuccess(res, updated, 200);
  } catch (err) {
    return next(err);
  }
}

async function getPublicBookReviews(req, res, next) {
  try {
    const result = await engagementService.getPublicBookReviews(req.params.id);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
}

async function createBookReview(req, res, next) {
  try {
    const created = await engagementService.createBookReview(
      req.params.id,
      req.body,
      buildAuditContext(req)
    );
    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
}

async function moderateBookReview(req, res, next) {
  try {
    const updated = await engagementService.moderateBookReview(
      req.params.id,
      req.body.status,
      buildAuditContext(req)
    );
    return sendSuccess(res, updated, 200);
  } catch (err) {
    return next(err);
  }
}

async function listInventoryAudits(req, res, next) {
  try {
    const result = await engagementService.listInventoryAudits(req.query);
    return sendPaginated(res, result.items, result.pagination);
  } catch (err) {
    return next(err);
  }
}

async function startInventoryAudit(req, res, next) {
  try {
    const created = await engagementService.startInventoryAudit(
      req.body,
      buildAuditContext(req)
    );
    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
}

async function scanBarcodeInAudit(req, res, next) {
  try {
    const barcode = req.body.barcode ?? req.body.scanned_barcode;
    const scan = await engagementService.scanBarcodeInAudit(
      req.params.id,
      barcode,
      req.user.id
    );
    return sendSuccess(res, scan, scan.already_scanned ? 200 : 201);
  } catch (err) {
    return next(err);
  }
}

async function completeInventoryAudit(req, res, next) {
  try {
    const updated = await engagementService.completeInventoryAudit(
      req.params.id,
      buildAuditContext(req)
    );
    return sendSuccess(res, updated, 200);
  } catch (err) {
    return next(err);
  }
}

async function getInventoryAuditReport(req, res, next) {
  try {
    const report = await engagementService.getInventoryAuditReport(
      req.params.id
    );
    return sendSuccess(res, report, 200);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listAcquisitionRequests,
  createAcquisitionRequest,
  toggleAcquisitionVote,
  updateAcquisitionRequestStatus,
  getPublicBookReviews,
  createBookReview,
  moderateBookReview,
  listInventoryAudits,
  startInventoryAudit,
  scanBarcodeInAudit,
  completeInventoryAudit,
  getInventoryAuditReport,
};
