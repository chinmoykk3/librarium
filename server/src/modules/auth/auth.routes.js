const express = require("express");
const { z } = require("zod");
const { validate } = require("../../middleware/validate");
const { authenticate } = require("../../middleware/authenticate");
const controller = require("./auth.controller");

const router = express.Router();

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
  totp_code: z.string().trim().max(32).optional(),
  mfa_code: z.string().trim().max(32).optional(),
});

const registerSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(150),
  email: z.string().trim().email("Valid email is required").max(190),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
  phone: z.string().trim().max(30).optional().nullable(),
});

const refreshSchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .optional()
  .default({});

const sessionIdParamsSchema = z.object({
  id: z.coerce.number().int().positive("Valid session id is required"),
});

const mfaCodeSchema = z.object({
  code: z.string().trim().min(6, "MFA code is required").max(32),
});

const mfaDisableSchema = z.object({
  code: z.string().trim().min(4, "MFA or backup code is required").max(32),
});

const ssoCodeParamsSchema = z.object({
  code: z.string().trim().min(2, "SSO provider code is required").max(60),
});

const ssoAuthorizeQuerySchema = z.object({
  redirect_uri: z.string().trim().url().max(500).optional(),
});

const ssoCallbackSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(190).optional(),
  full_name: z.string().trim().min(1).max(150).optional(),
  sub: z.string().trim().min(1).max(255).optional(),
  state: z.string().trim().min(1).max(1024).optional(),
  signature: z.string().trim().min(1).max(256).optional(),
  id_token_claims: z
    .object({
      email: z.string().trim().email("Valid email is required").max(190).optional(),
      name: z.string().trim().min(1).max(150).optional(),
      full_name: z.string().trim().min(1).max(150).optional(),
      sub: z.string().trim().min(1).max(255).optional(),
      iss: z.string().trim().max(500).optional(),
      aud: z
        .union([
          z.string().trim().max(255),
          z.array(z.string().trim().max(255)),
        ])
        .optional(),
    })
    .passthrough()
    .optional(),
});

router.post("/login", validate({ body: loginSchema }), controller.login);
router.post("/register", validate({ body: registerSchema }), controller.register);
router.post("/refresh", validate({ body: refreshSchema }), controller.refresh);
router.post("/logout", authenticate, controller.logout);
router.post("/logout-all", authenticate, controller.logoutAll);
router.get("/sessions", authenticate, controller.getSessions);
router.delete(
  "/sessions/:id",
  authenticate,
  validate({ params: sessionIdParamsSchema }),
  controller.revokeSession
);

// MFA (TOTP) endpoints
router.get("/mfa/status", authenticate, controller.getMfaStatus);
router.post("/mfa/setup", authenticate, controller.setupMfa);
router.post(
  "/mfa/verify",
  authenticate,
  validate({ body: mfaCodeSchema }),
  controller.verifyMfa
);
router.post(
  "/mfa/disable",
  authenticate,
  validate({ body: mfaDisableSchema }),
  controller.disableMfa
);

// OIDC / SSO endpoints
router.get("/sso/providers", controller.listSsoProviders);
router.get(
  "/sso/:code/authorize",
  validate({ params: ssoCodeParamsSchema, query: ssoAuthorizeQuerySchema }),
  controller.ssoAuthorize
);
router.post(
  "/sso/:code/callback",
  validate({ params: ssoCodeParamsSchema, body: ssoCallbackSchema }),
  controller.ssoCallback
);

module.exports = router;
