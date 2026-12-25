const db = require("../../config/db");
const finesService = require("./fines.service");
const { sendSuccess } = require("../../utils/apiResponse");
const { AppError } = require("../../middleware/errorHandler");
const { isStaffRole, resolveMemberForUser } = require("../../utils/patronScope");

const buildActor = (req) => ({
  id: req.user?.id ?? null,
  role: req.user?.role ?? null,
  ip: req.ip ?? null,
  requestId: req.id ?? null,
});

exports.getFines = async (req, res, next) => {
  try {
    let query = req.query;
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: false });
      if (!member) {
        return sendSuccess(
          res,
          {
            fines: [],
            live_overdue_estimates: [],
            summary: {
              total_assessed_paise: 0,
              total_paid_paise: 0,
              total_waived_paise: 0,
              total_outstanding_paise: 0,
              estimated_accruing_paise: 0,
            },
            pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
          },
          200,
        );
      }
      query = { ...req.query, member_id: member.id };
    }
    const result = await finesService.listFines(query);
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
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: false });
      const [[payment]] = await db.query(
        "SELECT member_id FROM payments WHERE id = ? LIMIT 1",
        [Number(req.params.id)]
      );
      if (payment && Number(payment.member_id) !== Number(member?.id)) {
        throw new AppError("You can only download receipts for your own payments", 403, {
          code: "FORBIDDEN",
        });
      }
    }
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
