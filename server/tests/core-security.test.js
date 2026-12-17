process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_for_core_security_suite";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { z } = require("zod");

const db = require("../src/config/db");
const createApp = require("../src/app");
const { authenticate } = require("../src/middleware/authenticate");
const { authorize } = require("../src/middleware/authorize");
const { validate } = require("../src/middleware/validate");
const { AppError } = require("../src/middleware/errorHandler");

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

function stopTestServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

function signToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1h" });
}

test("authenticate middleware rejects missing, malformed, and invalid tokens without logging", () => {
  const reqNoHeader = { headers: {} };
  let statusCode = null;
  let body = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  authenticate(reqNoHeader, res, () => assert.fail("Should not call next"));
  assert.equal(statusCode, 401);
  assert.ok(body.message);

  statusCode = null;
  body = null;
  authenticate(
    { headers: { authorization: "Token abc" } },
    res,
    () => assert.fail("Should not call next")
  );
  assert.equal(statusCode, 401);

  statusCode = null;
  body = null;
  authenticate(
    { headers: { authorization: "Bearer invalid.jwt.token" } },
    res,
    () => assert.fail("Should not call next")
  );
  assert.equal(statusCode, 401);

  const validToken = signToken({ id: 42, role: "Student" });
  const reqValid = { headers: { authorization: `Bearer ${validToken}` } };
  let calledNext = false;
  authenticate(reqValid, res, () => {
    calledNext = true;
  });
  assert.equal(calledNext, true);
  assert.equal(reqValid.user.id, 42);
  assert.equal(reqValid.user.role, "Student");
});

test("authorize middleware enforces roles and returns 403 Admin access required", () => {
  const adminGuard = authorize("Admin");
  let statusCode = null;
  let body = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  adminGuard({ user: { id: 2, role: "Student" } }, res, () =>
    assert.fail("Should not allow Student")
  );
  assert.equal(statusCode, 403);
  assert.equal(body.message, "Admin access required");

  let nextCalled = false;
  adminGuard({ user: { id: 1, role: "Admin" } }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test("validate middleware parses valid input and forwards AppError on invalid input", () => {
  const middleware = validate({
    body: z.object({ count: z.coerce.number().int().min(1) }),
  });

  const reqValid = { body: { count: "5" }, query: {}, params: {} };
  let passedErr = null;
  middleware(reqValid, {}, (err) => {
    passedErr = err || null;
  });
  assert.equal(passedErr, null);
  assert.equal(reqValid.body.count, 5);

  const reqInvalid = { body: { count: "0" }, query: {}, params: {} };
  middleware(reqInvalid, {}, (err) => {
    passedErr = err;
  });
  assert.ok(passedErr instanceof AppError);
  assert.equal(passedErr.statusCode, 400);
  assert.ok(passedErr.message);
});

test("app factory security headers, uploads dir, CORS, 404, and /api/health", async () => {
  const uploadsDir = path.join(__dirname, "../src/uploads");
  const app = createApp({
    corsOrigins: ["http://localhost:5173"],
    dbClient: {
      async query(sql) {
        assert.equal(sql, "SELECT 1");
        return [[{ 1: 1 }]];
      },
    },
  });

  assert.equal(fs.existsSync(uploadsDir), true);

  const { server, baseUrl } = await startTestServer(app);
  try {
    const healthRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "http://localhost:5173" },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("x-content-type-options"), "nosniff");
    assert.ok(healthRes.headers.get("x-request-id"));
    assert.equal(
      healthRes.headers.get("access-control-allow-origin"),
      "http://localhost:5173"
    );
    const healthData = await healthRes.json();
    assert.deepEqual(healthData, { status: "ok", database: "connected" });

    const corsDenied = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(corsDenied.status, 403);
    const corsDeniedBody = await corsDenied.json();
    assert.ok(corsDeniedBody.message);

    const notFound = await fetch(`${baseUrl}/api/nonexistent-endpoint`);
    assert.equal(notFound.status, 404);
    const notFoundBody = await notFound.json();
    assert.ok(notFoundBody.message);
  } finally {
    await stopTestServer(server);
  }
});

test("auth endpoints: register locks role to Student with bcrypt cost 12, login rejects plaintext passwords", async (t) => {
  const insertedRows = [];
  const bcryptHash = await bcrypt.hash("CorrectPass123!", 12);

  t.mock.method(db, "query", async (sql, params) => {
    if (sql.includes("SELECT id FROM users WHERE email")) {
      return [[]];
    }
    if (sql.includes("INSERT INTO users")) {
      insertedRows.push(params);
      return [{ insertId: 10 }];
    }
    if (sql.includes("SELECT id, full_name, email, password, role FROM users")) {
      if (params[0] === "plaintext@example.com") {
        return [
          [
            {
              id: 7,
              full_name: "Legacy Plaintext",
              email: "plaintext@example.com",
              password: "plain_password",
              role: "Student",
            },
          ],
        ];
      }
      if (params[0] === "valid@example.com") {
        return [
          [
            {
              id: 8,
              full_name: "Valid User",
              email: "valid@example.com",
              password: bcryptHash,
              role: "Admin",
            },
          ],
        ];
      }
      return [[]];
    }
    return [[]];
  });

  const app = createApp({ authRateLimitMax: 20 });
  const { server, baseUrl } = await startTestServer(app);

  try {
    // 1. Register attempting role escalation to Admin
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: "Escalation Attempt",
        email: "student@example.com",
        password: "Password123!",
        phone: "9999999999",
        role: "Admin",
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.success, true);
    assert.equal(insertedRows.length, 1);
    assert.equal(insertedRows[0][4], "Student");
    assert.ok(insertedRows[0][2].startsWith("$2a$12$") || insertedRows[0][2].startsWith("$2b$12$"));

    // 2. Login with plaintext stored password must fail with 401
    const plainRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "plaintext@example.com",
        password: "plain_password",
      }),
    });
    assert.equal(plainRes.status, 401);

    // 3. Login with valid bcrypt password succeeds with expected shape
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "valid@example.com",
        password: "CorrectPass123!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.ok(loginData.token);
    assert.deepEqual(loginData.user, {
      id: 8,
      full_name: "Valid User",
      email: "valid@example.com",
      role: "Admin",
    });
  } finally {
    await stopTestServer(server);
  }
});

test("protected routes require authentication and Admin RBAC", async (t) => {
  t.mock.method(db, "query", async (sql) => {
    if (sql.includes("UPDATE settings")) {
      return [{ affectedRows: 1 }];
    }
    return [[]];
  });

  const app = createApp();
  const { server, baseUrl } = await startTestServer(app);
  const studentToken = signToken({ id: 2, role: "Student" });
  const adminToken = signToken({ id: 1, role: "Admin" });

  try {
    const protectedEndpoints = [
      "/api/dashboard",
      "/api/reports",
      "/api/notifications",
      "/api/search?q=test",
      "/api/activity",
      "/api/profile",
      "/api/settings",
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`);
      assert.equal(res.status, 401, `Expected 401 for unauthenticated ${endpoint}`);
    }

    const studentSettingsRes = await fetch(`${baseUrl}/api/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        library_name: "Test",
        borrow_days: 7,
        fine_per_day: 5,
        max_books: 3,
      }),
    });
    assert.equal(studentSettingsRes.status, 403);

    const adminInvalidSettingsRes = await fetch(`${baseUrl}/api/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        library_name: "",
        borrow_days: 0,
        fine_per_day: -1,
        max_books: 0,
      }),
    });
    assert.equal(adminInvalidSettingsRes.status, 400);

    const adminValidSettingsRes = await fetch(`${baseUrl}/api/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        library_name: "Librarium Central",
        library_email: "desk@librarium.edu",
        library_phone: "1234567890",
        library_address: "Main Campus",
        borrow_days: "14",
        fine_per_day: "5",
        max_books: "3",
      }),
    });
    assert.equal(adminValidSettingsRes.status, 200);
    const settingsBody = await adminValidSettingsRes.json();
    assert.equal(settingsBody.success, true);

    const studentPostActivity = await fetch(`${baseUrl}/api/activity`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ title: "x", message: "y" }),
    });
    assert.equal(studentPostActivity.status, 403);

    const studentDeleteNotification = await fetch(`${baseUrl}/api/notifications`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(studentDeleteNotification.status, 403);
  } finally {
    await stopTestServer(server);
  }
});

test("rate limiter enforces limit on /api/auth", async (t) => {
  t.mock.method(db, "query", async () => [[]]);

  const app = createApp({ authRateLimitMax: 2, authRateLimitWindowMs: 60000 });
  const { server, baseUrl } = await startTestServer(app);

  try {
    const reqInit = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody@example.com", password: "secret" }),
    };

    const r1 = await fetch(`${baseUrl}/api/auth/login`, reqInit);
    const r2 = await fetch(`${baseUrl}/api/auth/login`, reqInit);
    const r3 = await fetch(`${baseUrl}/api/auth/login`, reqInit);

    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r3.status, 429);
  } finally {
    await stopTestServer(server);
  }
});

test("pino logger redacts authorization, cookie, password, and token", () => {
  const { PassThrough } = require("node:stream");
  const logger = require("../src/config/logger");
  const stream = new PassThrough();
  const chunks = [];
  stream.on("data", (chunk) => chunks.push(chunk.toString("utf8")));

  const testLogger = logger.createLogger({ level: "info" }, stream);
  testLogger.info(
    {
      authorization: "Bearer secret-jwt",
      cookie: "sid=abc",
      password: "my-password",
      token: "refresh-token",
      req: {
        headers: {
          authorization: "Bearer nested-jwt",
          cookie: "nested=cookie",
        },
        body: {
          password: "nested-password",
          token: "nested-token",
        },
      },
    },
    "redact check"
  );

  const output = chunks.join("");
  assert.ok(!output.includes("secret-jwt"));
  assert.ok(!output.includes("sid=abc"));
  assert.ok(!output.includes("my-password"));
  assert.ok(!output.includes("refresh-token"));
  assert.ok(!output.includes("nested-jwt"));
  assert.ok(!output.includes("nested=cookie"));
  assert.ok(!output.includes("nested-password"));
  assert.ok(!output.includes("nested-token"));
  assert.ok(output.includes("[REDACTED]"));
});
