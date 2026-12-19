const transfersService = require("./transfers.service");
const { sendSuccess, sendPaginated } = require("../../utils/apiResponse");

function getActor(req) {
  return {
    userId: req.user?.id ?? null,
    role: req.user?.role ?? null,
    ipAddress: req.ip ?? null,
    requestId: req.id ?? null,
  };
}

exports.getTransfers = async (req, res, next) => {
  try {
    const { items, meta } = await transfersService.listTransfers(req.query);
    return sendPaginated(res, items, meta);
  } catch (err) {
    return next(err);
  }
};

exports.createTransfer = async (req, res, next) => {
  try {
    const transfer = await transfersService.createTransfer(
      req.body,
      getActor(req)
    );
    return sendSuccess(res, transfer, 201);
  } catch (err) {
    return next(err);
  }
};

exports.dispatchTransfer = async (req, res, next) => {
  try {
    const transfer = await transfersService.dispatchTransfer(
      req.params.id,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, transfer);
  } catch (err) {
    return next(err);
  }
};

exports.receiveTransfer = async (req, res, next) => {
  try {
    const result = await transfersService.receiveTransfer(
      req.params.id,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.cancelTransfer = async (req, res, next) => {
  try {
    const transfer = await transfersService.cancelTransfer(
      req.params.id,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, transfer);
  } catch (err) {
    return next(err);
  }
};
