const svc = require("./acquisitions.service");
const { sendSuccess } = require("../../utils/apiResponse");

function getActor(req) {
  return {
    userId: req.user?.id ?? null,
    role: req.user?.role ?? null,
    ipAddress: req.ip ?? null,
    requestId: req.id ?? null,
  };
}

exports.getVendors = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listVendors()); } catch (err) { return next(err); }
};
exports.createVendor = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createVendor(req.body, getActor(req)), 201); } catch (err) { return next(err); }
};
exports.getBudgets = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listBudgets()); } catch (err) { return next(err); }
};
exports.createBudget = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createBudget(req.body, getActor(req)), 201); } catch (err) { return next(err); }
};
exports.getPurchaseOrders = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listPurchaseOrders()); } catch (err) { return next(err); }
};
exports.createPurchaseOrder = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createPurchaseOrder(req.body, getActor(req)), 201); } catch (err) { return next(err); }
};
exports.updatePurchaseOrderStatus = async (req, res, next) => {
  try { return sendSuccess(res, await svc.updatePurchaseOrderStatus(req.params.id, req.body, getActor(req))); } catch (err) { return next(err); }
};
exports.receivePurchaseOrder = async (req, res, next) => {
  try { return sendSuccess(res, await svc.receivePurchaseOrder(req.params.id, req.body, getActor(req))); } catch (err) { return next(err); }
};
exports.getSerials = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listSerials()); } catch (err) { return next(err); }
};
exports.createSerial = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createSerial(req.body), 201); } catch (err) { return next(err); }
};
exports.getSerialIssues = async (req, res, next) => {
  try { return sendSuccess(res, await svc.listSerialIssues(req.params.id)); } catch (err) { return next(err); }
};
exports.addSerialIssue = async (req, res, next) => {
  try { return sendSuccess(res, await svc.addSerialIssue(req.params.id, req.body), 201); } catch (err) { return next(err); }
};
exports.updateSerialIssue = async (req, res, next) => {
  try { return sendSuccess(res, await svc.updateSerialIssue(req.params.issueId, req.body)); } catch (err) { return next(err); }
};
