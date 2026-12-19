const automationService = require("./automation.service");
const { sendSuccess } = require("../../utils/apiResponse");

function getActor(req) {
  return {
    userId: req.user?.id ?? null,
    role: req.user?.role ?? null,
    ipAddress: req.ip ?? null,
    requestId: req.id ?? null,
  };
}

exports.getStatus = async (_req, res, next) => {
  try {
    const status = await automationService.getAutomationStatus();
    return sendSuccess(res, status);
  } catch (err) {
    return next(err);
  }
};

exports.runJob = async (req, res, next) => {
  try {
    const result = await automationService.runJob(
      req.params.jobName,
      getActor(req)
    );
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.getTemplates = async (_req, res, next) => {
  try {
    const templates = await automationService.listTemplates();
    return sendSuccess(res, templates);
  } catch (err) {
    return next(err);
  }
};

exports.updateTemplate = async (req, res, next) => {
  try {
    const updated = await automationService.updateTemplate(
      req.params.id,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
};

exports.getMyPreferences = async (req, res, next) => {
  try {
    const prefs = await automationService.getUserNotificationPreferences(
      req.user.id
    );
    return sendSuccess(res, prefs);
  } catch (err) {
    return next(err);
  }
};

exports.updateMyPreferences = async (req, res, next) => {
  try {
    const prefs = await automationService.updateUserNotificationPreferences(
      req.user.id,
      req.body
    );
    return sendSuccess(res, prefs);
  } catch (err) {
    return next(err);
  }
};
