const circulationService = require("./circulation.service");
const { sendSuccess, sendPaginated } = require("../../utils/apiResponse");

const buildActor = (req) => ({
  id: req.user?.id ?? null,
  role: req.user?.role ?? null,
  ip: req.ip ?? null,
  requestId: req.id ?? null,
});

exports.getBorrowings = async (req, res, next) => {
  try {
    const result = await circulationService.listBorrowings(req.query);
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
    const result = await circulationService.listReservations(req.query);
    return sendPaginated(res, result.items, result.pagination);
  } catch (err) {
    return next(err);
  }
};

exports.createReservation = async (req, res, next) => {
  try {
    const result = await circulationService.createReservation(
      req.body,
      buildActor(req),
    );
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

exports.cancelReservation = async (req, res, next) => {
  try {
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
