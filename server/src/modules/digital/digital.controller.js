const svc = require("./digital.service");
const { sendSuccess } = require("../../utils/apiResponse");
const { isStaffRole, resolveMemberForUser } = require("../../utils/patronScope");

exports.getBookAssets = async (req, res, next) => {
  try { return sendSuccess(res, await svc.listBookAssets(req.params.id)); } catch (err) { return next(err); }
};
exports.createBookAsset = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createBookAsset(req.params.id, req.body), 201); } catch (err) { return next(err); }
};
exports.getSignedUrl = async (req, res, next) => {
  try {
    return sendSuccess(
      res,
      await svc.generateSignedAssetUrl(req.params.id, req.user?.id, req.query.ttl)
    );
  } catch (err) {
    return next(err);
  }
};
exports.accessSignedAsset = async (req, res, next) => {
  try {
    const result = await svc.resolveSignedAssetAccess(req.params.token);
    if (req.query.redirect === "true" && result.asset.external_url) {
      return res.redirect(result.asset.external_url);
    }
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};
exports.getReadingLists = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listReadingLists()); } catch (err) { return next(err); }
};
exports.createReadingList = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createReadingList(req.body, req.user?.id), 201); } catch (err) { return next(err); }
};
exports.addReadingListItem = async (req, res, next) => {
  try { return sendSuccess(res, await svc.addReadingListItem(req.params.id, req.body), 201); } catch (err) { return next(err); }
};
exports.removeReadingListItem = async (req, res, next) => {
  try { return sendSuccess(res, await svc.removeReadingListItem(req.params.id, req.params.itemId)); } catch (err) { return next(err); }
};
exports.getEvents = async (_req, res, next) => {
  try { return sendSuccess(res, await svc.listEvents()); } catch (err) { return next(err); }
};
exports.createEvent = async (req, res, next) => {
  try { return sendSuccess(res, await svc.createEvent(req.body), 201); } catch (err) { return next(err); }
};
exports.rsvpEvent = async (req, res, next) => {
  try {
    let payload = req.body;
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: true });
      payload = { ...req.body, member_id: member.id };
    }
    return sendSuccess(res, await svc.rsvpEvent(req.params.id, payload), 201);
  } catch (err) {
    return next(err);
  }
};
exports.getEventRegistrations = async (req, res, next) => {
  try { return sendSuccess(res, await svc.listEventRegistrations(req.params.id)); } catch (err) { return next(err); }
};
exports.markAttended = async (req, res, next) => {
  try { return sendSuccess(res, await svc.markRegistrationAttended(req.params.regId)); } catch (err) { return next(err); }
};
