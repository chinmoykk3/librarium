const authService = require("./auth.service");

function loadApiResponse() {
  let resolved;
  try {
    resolved = require.resolve("../../utils/apiResponse");
  } catch (err) {
    if (err && err.code === "MODULE_NOT_FOUND") {
      return {
        sendSuccess(res, data, statusCode = 200, meta = {}) {
          const code = typeof statusCode === "number" ? statusCode : 200;
          return res.status(code).json({
            success: true,
            data,
            meta: {
              requestId: res.req?.id,
              timestamp: new Date().toISOString(),
              ...meta,
            },
          });
        },
        sendPaginated(res, data = [], pagination = {}, statusCode = 200) {
          const page = Number(pagination.page) || 1;
          const limit = Number(pagination.limit) || 20;
          const total = Number(pagination.total) || 0;
          const totalPages =
            Number(pagination.totalPages) ||
            Math.max(1, Math.ceil(total / limit));
          return res.status(statusCode).json({
            success: true,
            data,
            meta: {
              page,
              limit,
              total,
              totalPages,
              ...(pagination.sort ? { sort: pagination.sort } : {}),
              requestId: res.req?.id,
              timestamp: new Date().toISOString(),
            },
          });
        },
      };
    }
    throw err;
  }
  return require(resolved);
}

const { sendSuccess, sendPaginated } = loadApiResponse();

function extractRefreshToken(req) {
  const cookies = authService.parseCookies(req.headers.cookie);
  return (
    cookies[authService.REFRESH_COOKIE_NAME] ||
    (req.body && typeof req.body.refreshToken === "string"
      ? req.body.refreshToken
      : null)
  );
}

exports.login = async (req, res, next) => {
  try {
    const result = await authService.login({
      email: req.body.email,
      password: req.body.password,
      totp_code: req.body.totp_code,
      mfa_code: req.body.mfa_code,
      userAgent: req.headers["user-agent"],
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });

    res.cookie(
      authService.REFRESH_COOKIE_NAME,
      result.refreshToken,
      authService.getRefreshCookieOptions()
    );

    return sendSuccess(
      res,
      {
        accessToken: result.accessToken,
        token: result.token,
        expiresIn: result.expiresIn,
        user: result.user,
      },
      200,
      { requestId: req.id }
    );
  } catch (err) {
    return next(err);
  }
};

exports.register = async (req, res, next) => {
  try {
    const created = await authService.register({
      full_name: req.body.full_name,
      email: req.body.email,
      password: req.body.password,
      phone: req.body.phone,
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });

    return sendSuccess(res, created, 201, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.refresh = async (req, res, next) => {
  try {
    const rawRefreshToken = extractRefreshToken(req);
    const result = await authService.refresh({
      rawRefreshToken,
      userAgent: req.headers["user-agent"],
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });

    res.cookie(
      authService.REFRESH_COOKIE_NAME,
      result.refreshToken,
      authService.getRefreshCookieOptions()
    );

    return sendSuccess(
      res,
      {
        accessToken: result.accessToken,
        token: result.token,
        expiresIn: result.expiresIn,
        user: result.user,
      },
      200,
      { requestId: req.id }
    );
  } catch (err) {
    if (
      err &&
      (err.code === "REFRESH_TOKEN_REUSED" ||
        err.code === "REFRESH_TOKEN_EXPIRED" ||
        err.code === "ACCOUNT_UNAVAILABLE")
    ) {
      res.clearCookie(
        authService.REFRESH_COOKIE_NAME,
        authService.getClearCookieOptions()
      );
    }
    return next(err);
  }
};

exports.logout = async (req, res, next) => {
  try {
    const rawRefreshToken = extractRefreshToken(req);
    const result = await authService.logout({
      userId: req.user.id,
      userRole: req.user.role,
      familyIdFromJwt: req.user.family_id || null,
      rawRefreshToken,
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });

    res.clearCookie(
      authService.REFRESH_COOKIE_NAME,
      authService.getClearCookieOptions()
    );

    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.logoutAll = async (req, res, next) => {
  try {
    const result = await authService.logoutAll({
      userId: req.user.id,
      userRole: req.user.role,
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });

    res.clearCookie(
      authService.REFRESH_COOKIE_NAME,
      authService.getClearCookieOptions()
    );

    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.getSessions = async (req, res, next) => {
  try {
    const sessions = await authService.listSessions({
      userId: req.user.id,
      currentFamilyId: req.user.family_id || null,
    });

    return sendSuccess(res, sessions, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.revokeSession = async (req, res, next) => {
  try {
    const result = await authService.revokeSession({
      userId: req.user.id,
      userRole: req.user.role,
      sessionId: req.params.id,
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });

    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.listUsers = async (req, res, next) => {
  try {
    const { items, pagination } = await authService.listUsers(req.query);
    return sendPaginated(res, items, pagination, 200);
  } catch (err) {
    return next(err);
  }
};

exports.createStaffUser = async (req, res, next) => {
  try {
    const created = await authService.createStaffUser(req.body, {
      id: req.user?.id || null,
      role: req.user?.role || null,
      ip: authService.extractClientIp(req),
      requestId: req.id || null,
    });
    return sendSuccess(res, created, 201, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.updateUserRole = async (req, res, next) => {
  try {
    const updated = await authService.updateUserRole(
      req.params.id,
      req.body.role,
      {
        id: req.user?.id || null,
        role: req.user?.role || null,
        ip: authService.extractClientIp(req),
        requestId: req.id || null,
      }
    );
    return sendSuccess(res, updated, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.getMfaStatus = async (req, res, next) => {
  try {
    const status = await authService.getMfaStatus(req.user.id);
    return sendSuccess(res, status, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.setupMfa = async (req, res, next) => {
  try {
    const result = await authService.setupMfa({
      userId: req.user.id,
      userRole: req.user.role,
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });
    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.verifyMfa = async (req, res, next) => {
  try {
    const result = await authService.verifyMfa({
      userId: req.user.id,
      userRole: req.user.role,
      code: req.body.code,
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });
    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.disableMfa = async (req, res, next) => {
  try {
    const result = await authService.disableMfa({
      userId: req.user.id,
      userRole: req.user.role,
      code: req.body.code,
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });
    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.listSsoProviders = async (req, res, next) => {
  try {
    const providers = await authService.listActiveSsoProviders();
    return sendSuccess(res, providers, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.ssoAuthorize = async (req, res, next) => {
  try {
    const result = await authService.getSsoAuthorizeUrl({
      code: req.params.code,
      redirectUri: req.query.redirect_uri,
    });
    return sendSuccess(res, result, 200, { requestId: req.id });
  } catch (err) {
    return next(err);
  }
};

exports.ssoCallback = async (req, res, next) => {
  try {
    const result = await authService.ssoCallback({
      code: req.params.code,
      email: req.body.email,
      full_name: req.body.full_name,
      sub: req.body.sub,
      id_token_claims: req.body.id_token_claims,
      state: req.body.state,
      signature: req.body.signature || req.headers["x-sso-signature"],
      userAgent: req.headers["user-agent"],
      ip: authService.extractClientIp(req),
      requestId: req.id,
    });

    res.cookie(
      authService.REFRESH_COOKIE_NAME,
      result.refreshToken,
      authService.getRefreshCookieOptions()
    );

    return sendSuccess(
      res,
      {
        accessToken: result.accessToken,
        token: result.token,
        expiresIn: result.expiresIn,
        user: result.user,
        provider: result.provider,
        auto_provisioned: result.auto_provisioned,
      },
      200,
      { requestId: req.id }
    );
  } catch (err) {
    return next(err);
  }
};
