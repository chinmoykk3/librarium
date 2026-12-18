const reportsService = require("./reports.service");
const { sendSuccess } = require("../../utils/apiResponse");

exports.getSummaryAnalytics = async (req, res, next) => {
  try {
    const data = await reportsService.getAnalyticsSummary();
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

exports.getTurnoverAnalytics = async (req, res, next) => {
  try {
    const data = await reportsService.getTurnoverAnalytics(req.query);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

exports.getDeadStockAnalytics = async (req, res, next) => {
  try {
    const data = await reportsService.getDeadStockAnalytics(req.query);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

exports.getReconciliationAnalytics = async (req, res, next) => {
  try {
    const data = await reportsService.getReconciliationAnalytics(req.query);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

exports.getAgingAnalytics = async (req, res, next) => {
  try {
    const data = await reportsService.getAgingAnalytics();
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

exports.exportExcel = async (req, res, next) => {
  try {
    const { buffer, filename } = await reportsService.generateExcelExport(
      req.query.type,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`,
    );
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
};

exports.exportPdf = async (req, res, next) => {
  try {
    const { buffer, filename } = await reportsService.generatePdfExport(
      req.query.type,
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
