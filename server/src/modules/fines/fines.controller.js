const finesService = require("./fines.service");
const { sendSuccess } = require("../../utils/apiResponse");

const buildActor = (req) => ({
  id: req.user?.id ?? null,
  role: req.user?.role ?? null,
  ip: req.ip ?? null,
  requestId: req.id ?? null,
});

exports.getFines = async (req, res, next) => {
  try {
    const result = await finesService.listFines(req.query);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

exports.waiveFine = async (req, res, next) => {
  try {
    const result = await finesService.waiveFine(
      req.params.id,
      req.body,
      buildActor(req),
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

exports.collectPayment = async (req, res, next) => {
  try {
    const result = await finesService.collectPayment(
      req.body,
      buildActor(req),
    );
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

exports.getPaymentReceiptPdf = async (req, res, next) => {
  try {
    const { buffer, filename } = await finesService.generateReceiptPdf(
      req.params.id,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`,
    );
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
};

exports.createOnlineOrder = async (req, res, next) => {
  try {
    const result = await finesService.createOnlinePaymentOrder(
      req.body,
      buildActor(req),
    );
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

exports.handlePaymentWebhook = async (req, res, next) => {
  try {
    const signature =
      req.headers["x-librarium-signature"] ||
      req.headers["x-razorpay-signature"] ||
      req.headers["stripe-signature"];
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const result = await finesService.processOnlinePaymentWebhook(
      req.params.provider,
      req.body,
      rawBody,
      signature,
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

exports.completeTestOnlineOrder = async (req, res, next) => {
  try {
    const result = await finesService.completeTestOnlineOrder(
      req.body?.order_id,
      buildActor(req),
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};
