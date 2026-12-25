const svc = require("./spaces.service");
const { sendSuccess } = require("../../utils/apiResponse");
const { isStaffRole, resolveMemberForUser } = require("../../utils/patronScope");

function getActor(req) {
  return {
    userId: req.user?.id ?? null,
    role: req.user?.role ?? null,
    ipAddress: req.ip ?? null,
    requestId: req.id ?? null,
  };
}

exports.getSpaces = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listSpaces()); } catch (err) { return next(err); }
};
exports.createSpace = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createSpace(req.body), 201); } catch (err) { return next(err); }
};
exports.getBookings = async (req, res, next) => {
  try {
    let query = req.query;
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: false });
      if (!member) return sendSuccess(res, []);
      query = { ...req.query, member_id: member.id };
    }
    return sendSuccess(res, await svc.listBookings(query));
  } catch (err) {
    return next(err);
  }
};
exports.createBooking = async (req, res, next) => {
  try {
    let payload = req.body;
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: true });
      payload = { ...req.body, member_id: member.id };
    }
    return sendSuccess(res, await svc.createBooking(payload, getActor(req)), 201);
  } catch (err) {
    return next(err);
  }
};
exports.updateBookingStatus = async (req, res, next) => {
  try { return sendSuccess(res, await svc.updateBookingStatus(req.params.id, req.body)); } catch (err) { return next(err); }
};
exports.getEquipment = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listEquipment()); } catch (err) { return next(err); }
};
exports.createEquipment = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createEquipment(req.body), 201); } catch (err) { return next(err); }
};
exports.getEquipmentLoans = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listEquipmentLoans()); } catch (err) { return next(err); }
};
exports.issueEquipment = async (req, res, next) => {
  try { return sendSuccess(res, await svc.issueEquipment(req.params.id, req.body, getActor(req)), 201); } catch (err) { return next(err); }
};
exports.returnEquipment = async (req, res, next) => {
  try { return sendSuccess(res, await svc.returnEquipment(req.params.loanId, getActor(req))); } catch (err) { return next(err); }
};
