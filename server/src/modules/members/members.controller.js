const membersService = require("./members.service");
const { resolveMemberForUser } = require("../../utils/patronScope");
const {
  sendSuccess,
  sendPaginated,
  sendError,
} = require("../../utils/apiResponse");

function getActor(req) {
  return {
    userId: req.user?.id ?? null,
    role: req.user?.role ?? null,
    ipAddress: req.ip ?? null,
    requestId: req.id ?? null,
  };
}

exports.getMembershipTiers = async (req, res, next) => {
  try {
    const tiers = await membersService.listMembershipTiers(req.query);
    return sendSuccess(res, tiers);
  } catch (err) {
    return next(err);
  }
};

exports.createMembershipTier = async (req, res, next) => {
  try {
    const tier = await membersService.createMembershipTier(
      req.body,
      getActor(req)
    );
    return sendSuccess(res, tier, 201);
  } catch (err) {
    return next(err);
  }
};

exports.updateMembershipTier = async (req, res, next) => {
  try {
    const tier = await membersService.updateMembershipTier(
      req.params.id,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, tier);
  } catch (err) {
    return next(err);
  }
};

exports.getMyMemberProfile = async (req, res, next) => {
  try {
    const member = await resolveMemberForUser(req.user, { autoCreate: true });
    return sendSuccess(res, member);
  } catch (err) {
    return next(err);
  }
};

exports.getMembers = async (req, res, next) => {
  try {
    const { items, meta } = await membersService.listMembers(req.query);
    return sendPaginated(res, items, meta);
  } catch (err) {
    return next(err);
  }
};

exports.getMember = async (req, res, next) => {
  try {
    const member = await membersService.getMemberDetails(req.params.id);
    return sendSuccess(res, member);
  } catch (err) {
    return next(err);
  }
};

exports.createMember = async (req, res, next) => {
  try {
    const member = await membersService.createMember(req.body, getActor(req));
    return sendSuccess(res, member, 201);
  } catch (err) {
    return next(err);
  }
};

exports.updateMember = async (req, res, next) => {
  try {
    const member = await membersService.updateMember(
      req.params.id,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, member);
  } catch (err) {
    return next(err);
  }
};

exports.deleteMember = async (req, res, next) => {
  try {
    const result = await membersService.deleteMember(
      req.params.id,
      getActor(req)
    );
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.blockMember = async (req, res, next) => {
  try {
    const member = await membersService.setMemberBlock(
      req.params.id,
      true,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, member);
  } catch (err) {
    return next(err);
  }
};

exports.unblockMember = async (req, res, next) => {
  try {
    const member = await membersService.setMemberBlock(
      req.params.id,
      false,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, member);
  } catch (err) {
    return next(err);
  }
};

exports.getMemberCardPdf = async (req, res, next) => {
  try {
    const { buffer, filename } = await membersService.generateMemberCardPdf(
      req.params.id,
      { cardId: req.query.cardId }
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    res.setHeader("Content-Length", buffer.length);
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
};

exports.listAllMemberCards = async (req, res, next) => {
  try {
    const { items, meta } = await membersService.listMemberCardsRegistry(
      req.query
    );
    return sendPaginated(res, items, meta);
  } catch (err) {
    return next(err);
  }
};

exports.getMemberCards = async (req, res, next) => {
  try {
    const data = await membersService.listMemberCards(req.params.id);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
};

exports.issueMemberCard = async (req, res, next) => {
  try {
    const result = await membersService.issueMemberCard(
      req.params.id,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

exports.revokeMemberCard = async (req, res, next) => {
  try {
    const card = await membersService.revokeMemberCard(
      req.params.cardId,
      req.body,
      getActor(req)
    );
    return sendSuccess(res, card);
  } catch (err) {
    return next(err);
  }
};

exports.scanMemberCard = async (req, res, next) => {
  try {
    const result = await membersService.scanMemberCard(
      req.params.code || req.query.code
    );
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

exports.getBatchCardsPdf = async (req, res, next) => {
  try {
    const { buffer, filename } = await membersService.generateBatchCardsPdf(
      req.body
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", buffer.length);
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
};

exports.getMemberClearancePdf = async (req, res, next) => {
  try {
    const result = await membersService.generateClearanceCertificatePdf(
      req.params.id,
      getActor(req)
    );
    if (!result.cleared) {
      return sendError(
        res,
        409,
        result.message,
        "CLEARANCE_DENIED",
        result.obligations
      );
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`
    );
    res.setHeader("Content-Length", result.buffer.length);
    return res.send(result.buffer);
  } catch (err) {
    return next(err);
  }
};

exports.importMembers = async (req, res, next) => {
  try {
    const dryRun = req.query.dryRun ?? req.body?.dryRun;
    const skipErrors = req.query.skipErrors ?? req.body?.skipErrors;
    const result = await membersService.bulkImportMembers(
      { ...req.body, dryRun, skipErrors },
      getActor(req)
    );
    return sendSuccess(res, result, result.dryRun ? 200 : 201);
  } catch (err) {
    return next(err);
  }
};
