const db = require("../../config/db");
const circulationService = require("./circulation.service");
const { sendSuccess, sendPaginated } = require("../../utils/apiResponse");
const { AppError } = require("../../middleware/errorHandler");
const { isStaffRole, resolveMemberForUser } = require("../../utils/patronScope");

const buildActor = (req) => ({
  id: req.user?.id ?? null,
  role: req.user?.role ?? null,
  ip: req.ip ?? null,
  requestId: req.id ?? null,
});

exports.getBorrowings = async (req, res, next) => {
  try {
    let query = req.query;
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: false });
      if (!member) {
        return sendPaginated(res, [], { page: 1, limit: 20, total: 0, totalPages: 1 });
      }
      query = { ...req.query, member_id: member.id };
    }
    const result = await circulationService.listBorrowings(query);
    return sendPaginated(res, result.items, result.pagination);
  } catch (err) {
    return next(err);
  }
};

exports.issueBook = async (req, res, next) => {
  try {
    const result = await circulationService.issueBook(req.body, buildActor(req));
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

exports.returnBook = async (req, res, next) => {
  try {
    const result = await circulationService.returnBook(
      req.params.id,
      req.body,
      buildActor(req),
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

exports.renewBorrowing = async (req, res, next) => {
  try {
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: false });
      const [[row]] = await db.query(
        "SELECT member_id FROM borrowings WHERE id = ? LIMIT 1",
        [Number(req.params.id)]
      );
      if (row && Number(row.member_id) !== Number(member?.id)) {
        throw new AppError("You can only renew your own borrowings", 403, {
          code: "FORBIDDEN",
        });
      }
    }
    const result = await circulationService.renewBorrowing(
      req.params.id,
      buildActor(req),
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

exports.markLost = async (req, res, next) => {
  try {
    const result = await circulationService.markLost(
      req.params.id,
      req.body,
      buildActor(req),
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

exports.getReservations = async (req, res, next) => {
  try {
    let query = req.query;
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: false });
      if (!member) {
        return sendPaginated(res, [], { page: 1, limit: 20, total: 0, totalPages: 1 });
      }
      query = { ...req.query, member_id: member.id };
    }
    const result = await circulationService.listReservations(query);
    return sendPaginated(res, result.items, result.pagination);
  } catch (err) {
    return next(err);
  }
};

exports.createReservation = async (req, res, next) => {
  try {
    let payload = req.body;
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: true });
      payload = { ...req.body, member_id: member.id, member_code: undefined };
    }
    const result = await circulationService.createReservation(
      payload,
      buildActor(req),
    );
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

exports.cancelReservation = async (req, res, next) => {
  try {
    if (req.user && !isStaffRole(req.user.role)) {
      const member = await resolveMemberForUser(req.user, { autoCreate: false });
      const [[row]] = await db.query(
        "SELECT member_id FROM reservations WHERE id = ? LIMIT 1",
        [Number(req.params.id)]
      );
      if (row && Number(row.member_id) !== Number(member?.id)) {
        throw new AppError("You can only cancel your own reservations", 403, {
          code: "FORBIDDEN",
        });
      }
    }
    const result = await circulationService.cancelReservation(
      req.params.id,
      buildActor(req),
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

exports.sendOverdueReminders = async (req, res, next) => {
  try {
    const result = await circulationService.dispatchOverdueReminders(
      buildActor(req),
    );
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};
