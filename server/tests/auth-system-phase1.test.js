process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_for_phase1_auth_system_suite";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const db = require("../src/config/db");
const createApp = require("../src/app");
const { authorize, getPermissionsForRole } = require("../src/middleware/authorize");
const { authenticate } = require("../src/middleware/authenticate");
const notificationService = require("../src/services/notificationService");
const docsRoutes = require("../src/routes/docsRoutes");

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

function signToken(payload, expiresIn = "15m") {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });
}

function extractCookieValue(setCookieHeader, name) {
  if (!setCookieHeader) return null;
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  for (const item of list) {
    const parts = item.split(";")[0];
    const idx = parts.indexOf("=");
    if (idx !== -1 && parts.slice(0, idx).trim() === name) {
      return decodeURIComponent(parts.slice(idx + 1).trim());
    }
  }
  return null;
}

test("RBAC: authorize supports both role strings and granular resource:action permissions", () => {
  const makeRes = () => {
    const res = {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    return res;
  };

  // Admin & SUPER_ADMIN grant all permissions (*)
  for (const role of ["Admin", "SUPER_ADMIN"]) {
    let called = false;
    authorize("catalog:create")({ user: { id: 1, role } }, makeRes(), () => {
      called = true;
    });
    assert.equal(called, true, `${role} should pass catalog:create`);

    called = false;
    authorize("Admin", "SUPER_ADMIN")({ user: { id: 1, role } }, makeRes(), () => {
      called = true;
    });
    assert.equal(called, true, `${role} should pass role check`);
  }

  // LIBRARIAN has catalog:create and fines:waive, ASSISTANT has catalog:create but NOT fines:waive
  let librarianAllowed = false;
  authorize("fines:waive")(
    { user: { id: 2, role: "LIBRARIAN" } },
    makeRes(),
    () => {
      librarianAllowed = true;
    }
  );
  assert.equal(librarianAllowed, true);

  const resAssist = makeRes();
  authorize("fines:waive")(
    { user: { id: 3, role: "ASSISTANT" } },
    resAssist,
    () => assert.fail("ASSISTANT should not waive fines")
  );
  assert.equal(resAssist.statusCode, 403);

  // STUDENT has catalog:read, not catalog:create
  let studentRead = false;
  authorize("catalog:read")(
    { user: { id: 4, role: "Student" } },
    makeRes(),
    () => {
      studentRead = true;
    }
  );
  assert.equal(studentRead, true);

  const resStudent = makeRes();
  authorize("catalog:create")(
    { user: { id: 4, role: "Student" } },
    resStudent,
    () => assert.fail("Student should not create catalog")
  );
  assert.equal(resStudent.statusCode, 403);

  // authenticate resolves permissions onto req.user
  const token = signToken({ id: 5, role: "LIBRARIAN" });
  const req = { headers: { authorization: `Bearer ${token}` } };
  let authed = false;
  authenticate(req, makeRes(), () => {
    authed = true;
  });
  assert.equal(authed, true);
  assert.deepEqual(req.user.permissions, getPermissionsForRole("LIBRARIAN"));
});

test("Auth v1: login sets librarium_rt cookie + 15m JWT, refresh rotates token, replay revokes family", async (t) => {
  const passwordHash = await bcrypt.hash("StrongPass!123", 12);
  const refreshTokensStore = [];
  let nextTokenId = 1;

  const mockExec = async (sql, params = []) => {
    if (sql.includes("SELECT * FROM users WHERE email = ?")) {
      if (params[0] === "librarian@librarium.edu") {
        return [
          [
            {
              id: 11,
              public_id: "01JABCDEF1234567890ABCDEFG",
              full_name: "Head Librarian",
              email: "librarian@librarium.edu",
              password: passwordHash,
              role: "LIBRARIAN",
              status: "ACTIVE",
              failed_logins: 0,
            },
          ],
        ];
      }
      return [[]];
    }

    if (sql.includes("SELECT * FROM users WHERE id = ?")) {
      if (params[0] === 11) {
        return [
          [
            {
              id: 11,
              public_id: "01JABCDEF1234567890ABCDEFG",
              full_name: "Head Librarian",
              email: "librarian@librarium.edu",
              password: passwordHash,
              role: "LIBRARIAN",
              status: "ACTIVE",
            },
          ],
        ];
      }
      return [[]];
    }

    if (sql.includes("INSERT INTO refresh_tokens")) {
      const [user_id, token_hash, family_id, user_agent, ip_address, expires_at] = params;
      const row = {
        id: nextTokenId++,
        user_id,
        token_hash,
        family_id,
        user_agent,
        ip_address,
        expires_at,
        revoked_at: null,
        created_at: new Date(),
      };
      refreshTokensStore.push(row);
      return [{ insertId: row.id }];
    }

    if (sql.includes("SELECT * FROM refresh_tokens WHERE token_hash = ?")) {
      const found = refreshTokensStore.filter((r) => r.token_hash === params[0]);
      return [found];
    }

    if (sql.includes("UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE family_id = ?")) {
      for (const r of refreshTokensStore) {
        if (r.family_id === params[0] && !r.revoked_at) {
          r.revoked_at = new Date();
        }
      }
      return [{ affectedRows: 1 }];
    }

    if (sql.includes("UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?")) {
      for (const r of refreshTokensStore) {
        if (r.id === params[0]) {
          r.revoked_at = new Date();
        }
      }
      return [{ affectedRows: 1 }];
    }

    if (sql.includes("FROM refresh_tokens") && sql.includes("WHERE user_id = ? AND revoked_at IS NULL")) {
      return [
        refreshTokensStore.filter(
          (r) => r.user_id === params[0] && !r.revoked_at && new Date(r.expires_at) > new Date()
        ),
      ];
    }

    if (sql.includes("UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL")) {
      let count = 0;
      for (const r of refreshTokensStore) {
        if (r.user_id === params[0] && !r.revoked_at) {
          r.revoked_at = new Date();
          count += 1;
        }
      }
      return [{ affectedRows: count }];
    }

    if (sql.includes("INSERT INTO audit_logs")) {
      const err = new Error("Table 'test.audit_logs' doesn't exist");
      err.code = "ER_NO_SUCH_TABLE";
      throw err;
    }

    return [[]];
  };

  t.mock.method(db, "query", mockExec);
  t.mock.method(db, "withTransaction", async (fn) =>
    fn({ query: mockExec })
  );

  const app = createApp();
  const { server, baseUrl } = await startTestServer(app);

  try {
    // 1. Login
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "librarian@librarium.edu",
        password: "StrongPass!123",
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    assert.equal(loginJson.success, true);
    assert.ok(loginJson.data.accessToken);
    assert.equal(loginJson.data.user.role, "LIBRARIAN");

    const decoded = jwt.verify(loginJson.data.accessToken, process.env.JWT_SECRET);
    assert.equal(decoded.id, 11);
    assert.ok(decoded.exp - decoded.iat <= 900);

    const setCookies = loginRes.headers.getSetCookie();
    assert.ok(setCookies.some((c) => c.includes("librarium_rt=") && c.includes("HttpOnly") && c.includes("SameSite=Lax")));
    const firstRt = extractCookieValue(setCookies, "librarium_rt");
    assert.ok(firstRt);
    assert.equal(refreshTokensStore.length, 1);
    assert.equal(
      refreshTokensStore[0].token_hash,
      crypto.createHash("sha256").update(firstRt).digest("hex")
    );

    // 2. Refresh rotates token in the same family
    const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { Cookie: `librarium_rt=${encodeURIComponent(firstRt)}` },
    });
    assert.equal(refreshRes.status, 200);
    const refreshJson = await refreshRes.json();
    assert.equal(refreshJson.success, true);
    assert.ok(refreshJson.data.accessToken);
    const secondRt = extractCookieValue(refreshRes.headers.getSetCookie(), "librarium_rt");
    assert.ok(secondRt && secondRt !== firstRt);
    assert.equal(refreshTokensStore.length, 2);
    assert.equal(refreshTokensStore[0].family_id, refreshTokensStore[1].family_id);
    assert.ok(refreshTokensStore[0].revoked_at !== null);
    assert.equal(refreshTokensStore[1].revoked_at, null);

    // 3. List sessions returns active session
    const sessionsRes = await fetch(`${baseUrl}/api/v1/auth/sessions`, {
      headers: { Authorization: `Bearer ${refreshJson.data.accessToken}` },
    });
    assert.equal(sessionsRes.status, 200);
    const sessionsJson = await sessionsRes.json();
    assert.equal(sessionsJson.data.length, 1);
    assert.equal(sessionsJson.data[0].is_current, true);

    // 4. Replay detection: reusing firstRt revokes ENTIRE family and returns 401
    const replayRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { Cookie: `librarium_rt=${encodeURIComponent(firstRt)}` },
    });
    assert.equal(replayRes.status, 401);
    assert.ok(refreshTokensStore[1].revoked_at !== null, "Entire family must be revoked on replay");

    // Subsequent attempt with secondRt must also fail 401
    const secondReplayRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { Cookie: `librarium_rt=${encodeURIComponent(secondRt)}` },
    });
    assert.equal(secondReplayRes.status, 401);
  } finally {
    await stopTestServer(server);
  }
});

test("System v1: branches, holidays, audit-logs, health probes, and OpenAPI 3.1 docs", async (t) => {
  const branches = [{ id: 1, code: "MAIN", name: "Main Library", timezone: "Asia/Kolkata", is_active: 1 }];
  const holidays = [{ id: 1, branch_id: null, holiday_date: "2026-01-26", name: "Republic Day" }];
  const auditLogs = [
    {
      id: 10,
      actor_user_id: 1,
      actor_role: "Admin",
      action: "BRANCH_CREATED",
      entity_type: "branches",
      entity_id: "1",
      before_json: null,
      after_json: JSON.stringify({ code: "MAIN" }),
      ip_address: Buffer.from([127, 0, 0, 1]),
      request_id: "req_1",
      created_at: new Date(),
      actor_name: "Admin",
      actor_email: "admin@librarium.edu",
    },
  ];

  t.mock.method(db, "query", async (sql, params = []) => {
    if (sql === "SELECT 1") return [[{ 1: 1 }]];
    if (sql.includes("FROM branches") && sql.includes("WHERE code = ?")) {
      return [branches.filter((b) => b.code === params[0])];
    }
    if (sql.includes("FROM branches") && sql.includes("WHERE id = ?")) {
      return [branches.filter((b) => b.id === Number(params[0]))];
    }
    if (sql.includes("INSERT INTO branches")) {
      const b = {
        id: 2,
        code: params[0],
        name: params[1],
        email: params[2],
        phone: params[3],
        address: params[4],
        timezone: params[5],
        is_active: params[6],
      };
      branches.push(b);
      return [{ insertId: 2 }];
    }
    if (sql.includes("FROM branches")) return [branches];

    if (sql.includes("FROM holidays WHERE holiday_date = ?")) {
      return [holidays.filter((h) => h.holiday_date === params[0] && h.branch_id === params[1])];
    }
    if (sql.includes("INSERT INTO holidays")) {
      const h = { id: 2, branch_id: params[0], holiday_date: params[1], name: params[2] };
      holidays.push(h);
      return [{ insertId: 2 }];
    }
    if (sql.includes("FROM holidays h") && sql.includes("WHERE h.id = ?")) {
      return [holidays.filter((h) => h.id === Number(params[0]))];
    }
    if (sql.includes("FROM holidays")) return [holidays];

    if (sql.includes("COUNT(*) AS total FROM audit_logs")) {
      return [[{ total: auditLogs.length }]];
    }
    if (sql.includes("FROM audit_logs a")) {
      return [auditLogs];
    }
    return [[]];
  });

  const app = createApp({
    dbClient: {
      async query(sql) {
        assert.equal(sql, "SELECT 1");
        return [[{ 1: 1 }]];
      },
      pool: {
        config: { connectionLimit: 10 },
        pool: {
          _allConnections: [1, 2],
          _freeConnections: [1, 2],
          _connectionQueue: [],
        },
      },
    },
  });
  const { server, baseUrl } = await startTestServer(app);
  const adminToken = signToken({ id: 1, role: "Admin" });
  const studentToken = signToken({ id: 2, role: "Student" });

  try {
    // Health probes
    const liveRes = await fetch(`${baseUrl}/api/v1/health/live`);
    assert.equal(liveRes.status, 200);
    const liveJson = await liveRes.json();
    assert.equal(liveJson.success, true);
    assert.equal(liveJson.data.status, "live");

    const readyRes = await fetch(`${baseUrl}/api/v1/health/ready`);
    assert.equal(readyRes.status, 200);
    const readyJson = await readyRes.json();
    assert.equal(readyJson.data.status, "ready");
    assert.equal(readyJson.data.pool.connectionLimit, 10);

    // Branches RBAC + CRUD
    const studentCreateBranch = await fetch(`${baseUrl}/api/v1/branches`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ code: "ENG", name: "Engineering" }),
    });
    assert.equal(studentCreateBranch.status, 403);

    const createBranchRes = await fetch(`${baseUrl}/api/v1/branches`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ code: "ENG", name: "Engineering Library" }),
    });
    assert.equal(createBranchRes.status, 201);
    const createdBranch = await createBranchRes.json();
    assert.equal(createdBranch.data.code, "ENG");

    // Holidays
    const createHolidayRes = await fetch(`${baseUrl}/api/v1/holidays`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ holiday_date: "2026-08-15", name: "Independence Day" }),
    });
    assert.equal(createHolidayRes.status, 201);

    // Audit Logs
    const auditRes = await fetch(
      `${baseUrl}/api/v1/audit-logs?entity_type=branches&action=BRANCH_CREATED`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(auditRes.status, 200);
    const auditJson = await auditRes.json();
    assert.equal(auditJson.meta.total, 1);
    assert.equal(auditJson.data[0].ip_address, "127.0.0.1");
    assert.deepEqual(auditJson.data[0].after_json, { code: "MAIN" });

    // OpenAPI 3.1 JSON + Docs HTML
    const specRes = await fetch(`${baseUrl}/api/v1/openapi.json`);
    assert.equal(specRes.status, 200);
    const spec = await specRes.json();
    assert.equal(spec.openapi, "3.1.0");
    assert.ok(spec.paths["/auth/login"]);
    assert.ok(spec.paths["/opac/books"]);
    assert.ok(spec.paths["/branches"]);
    assert.ok(spec.paths["/health/ready"]);

    const docsRes = await fetch(`${baseUrl}/api/v1/docs`);
    assert.equal(docsRes.status, 200);
    const docsHtml = await docsRes.text();
    assert.ok(docsHtml.includes("Librarium API v1"));

    const jsRes = await fetch(`${baseUrl}/api/v1/docs/explorer.js`);
    assert.equal(jsRes.status, 200);
  } finally {
    await stopTestServer(server);
  }
});

test("Notifications: markAllRead and clearNotifications scope to user_id without wiping other users", async (t) => {
  const rows = [
    { id: 1, user_id: 10, title: "User 10", is_read: false },
    { id: 2, user_id: 20, title: "User 20", is_read: false },
    { id: 3, user_id: null, title: "Legacy broadcast", is_read: false },
  ];

  t.mock.method(db, "query", async (sql, params = []) => {
    if (sql.includes("UPDATE notifications") && sql.includes("WHERE user_id = ? OR user_id IS NULL")) {
      const uid = params[0];
      for (const r of rows) {
        if (r.user_id === uid || r.user_id === null) r.is_read = true;
      }
      return [{ affectedRows: 2 }];
    }
    if (sql.includes("DELETE FROM notifications") && sql.includes("WHERE user_id = ? OR user_id IS NULL")) {
      const uid = params[0];
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (rows[i].user_id === uid || rows[i].user_id === null) rows.splice(i, 1);
      }
      return [{ affectedRows: 2 }];
    }
    return [[]];
  });

  await notificationService.markAllRead(10);
  assert.equal(rows.find((r) => r.id === 1).is_read, true);
  assert.equal(rows.find((r) => r.id === 3).is_read, true);
  assert.equal(rows.find((r) => r.id === 2).is_read, false, "Must NOT mark user 20's notification read");

  await notificationService.clearNotifications(10);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].user_id, 20, "Must NOT wipe user 20's notification");
});

test("OpenAPI parser parses openapi.yaml cleanly and mountOptionalRouter handles missing vs errored modules", () => {
  const spec = docsRoutes.loadOpenApiSpec(true);
  assert.equal(spec.openapi, "3.1.0");
  assert.ok(Object.keys(spec.paths).length >= 60);
  assert.ok(spec.paths["/announcements"]);
  assert.ok(spec.paths["/announcements/all"]);
  assert.ok(spec.paths["/admin/users"]);
  assert.ok(spec.paths["/admin/users/{id}/role"]);
  assert.ok(spec.paths["/acquisition-requests"]);
  assert.ok(spec.paths["/inventory-audits"]);

  const fakeApp = { use() {} };
  assert.equal(
    createApp.mountOptionalRouter(
      fakeApp,
      "/api/v1",
      "./modules/nonexistent/unmerged.routes"
    ),
    false
  );
  const fs = require("node:fs");
  const path = require("node:path");
  const engagementPath = path.resolve(
    __dirname,
    "../src/modules/engagement/engagement.routes.js"
  );
  assert.equal(
    createApp.mountOptionalRouter(
      fakeApp,
      "/api/v1",
      "./modules/engagement/engagement.routes"
    ),
    fs.existsSync(engagementPath)
  );
});

test("Announcements v1: public active GET, Admin/Librarian CRUD, RBAC 403 for Student", async (t) => {
  const announcements = [
    {
      id: 1,
      title: "Exam Hours",
      message: "Open until midnight",
      severity: "INFO",
      is_active: 1,
      starts_at: null,
      ends_at: null,
      created_by_user_id: 1,
      created_at: new Date(),
    },
  ];

  t.mock.method(db, "query", async (sql, params = []) => {
    if (sql.includes("FROM announcements") && sql.includes("WHERE is_active = 1")) {
      return [announcements.filter((a) => a.is_active === 1)];
    }
    if (sql.includes("FROM announcements a")) {
      return [announcements];
    }
    if (sql.includes("INSERT INTO announcements")) {
      const row = {
        id: announcements.length + 1,
        title: params[0],
        message: params[1],
        severity: params[2],
        is_active: params[3],
        starts_at: params[4],
        ends_at: params[5],
        created_by_user_id: params[6],
        created_at: new Date(),
      };
      announcements.push(row);
      return [{ insertId: row.id }];
    }
    if (sql.includes("FROM announcements WHERE id = ?")) {
      return [announcements.filter((a) => a.id === Number(params[0]))];
    }
    if (sql.includes("UPDATE announcements SET")) {
      const id = Number(params[params.length - 1]);
      const found = announcements.find((a) => a.id === id);
      if (found) found.is_active = params[0];
      return [{ affectedRows: found ? 1 : 0 }];
    }
    if (sql.includes("DELETE FROM announcements WHERE id = ?")) {
      const idx = announcements.findIndex((a) => a.id === Number(params[0]));
      if (idx >= 0) announcements.splice(idx, 1);
      return [{ affectedRows: idx >= 0 ? 1 : 0 }];
    }
    return [[]];
  });

  const app = createApp();
  const { server, baseUrl } = await startTestServer(app);
  const studentToken = signToken({ id: 2, role: "Student" });
  const adminToken = signToken({ id: 1, role: "Admin" });

  try {
    // Public GET returns active banners without auth
    const pubRes = await fetch(`${baseUrl}/api/v1/announcements`);
    assert.equal(pubRes.status, 200);
    const pubJson = await pubRes.json();
    assert.equal(pubJson.success, true);
    assert.equal(pubJson.data.length, 1);

    // Student blocked on /all and POST
    const stuAll = await fetch(`${baseUrl}/api/v1/announcements/all`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(stuAll.status, 403);

    const stuPost = await fetch(`${baseUrl}/api/v1/announcements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ title: "Nope", message: "Blocked" }),
    });
    assert.equal(stuPost.status, 403);

    // Admin creates, lists all, patches, deletes
    const createRes = await fetch(`${baseUrl}/api/v1/announcements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: "Maintenance",
        message: "Closed Sunday 9-11am",
        severity: "WARNING",
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = await createRes.json();
    assert.equal(createdJson.data.severity, "WARNING");

    const allRes = await fetch(`${baseUrl}/api/v1/announcements/all`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(allRes.status, 200);
    const allJson = await allRes.json();
    assert.equal(allJson.data.length, 2);

    const patchRes = await fetch(`${baseUrl}/api/v1/announcements/2`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ is_active: false }),
    });
    assert.equal(patchRes.status, 200);

    const delRes = await fetch(`${baseUrl}/api/v1/announcements/2`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delRes.status, 200);
  } finally {
    await stopTestServer(server);
  }
});

test("Admin Users v1: list, create staff user with bcrypt hash, update role, RBAC enforced", async (t) => {
  const users = [
    {
      id: 1,
      public_id: "01J00000000000000000000001",
      full_name: "Root Admin",
      email: "admin@librarium.edu",
      phone: null,
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      last_login_at: null,
      created_at: new Date(),
    },
  ];
  let lastInsertedPassword = null;

  t.mock.method(db, "query", async (sql, params = []) => {
    if (sql.includes("SELECT COUNT(*) AS total FROM users")) {
      return [[{ total: users.length }]];
    }
    if (sql.includes("FROM users") && sql.includes("ORDER BY id DESC")) {
      return [users];
    }
    if (sql.includes("SELECT id FROM users WHERE email = ?")) {
      return [users.filter((u) => u.email === params[0])];
    }
    if (sql.includes("INSERT INTO users (public_id")) {
      lastInsertedPassword = params[3];
      const row = {
        id: users.length + 1,
        public_id: params[0],
        full_name: params[1],
        email: params[2],
        phone: params[4],
        role: params[5],
        status: params[6] || "ACTIVE",
        last_login_at: null,
        created_at: new Date(),
      };
      users.push(row);
      return [{ insertId: row.id }];
    }
    if (sql.includes("FROM users WHERE id = ?")) {
      return [users.filter((u) => u.id === Number(params[0]))];
    }
    if (sql.includes("UPDATE users SET role = ? WHERE id = ?")) {
      const target = users.find((u) => u.id === Number(params[1]));
      if (target) target.role = params[0];
      return [{ affectedRows: target ? 1 : 0 }];
    }
    if (sql.includes("SELECT id FROM roles WHERE code = ?")) {
      return [[{ id: 2 }]];
    }
    return [[]];
  });

  const app = createApp();
  const { server, baseUrl } = await startTestServer(app);
  const librarianToken = signToken({ id: 5, role: "LIBRARIAN" });
  const adminToken = signToken({ id: 1, role: "SUPER_ADMIN" });

  try {
    // Librarian cannot access /api/v1/admin/users
    const deniedRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${librarianToken}` },
    });
    assert.equal(deniedRes.status, 403);

    // Super Admin creates LIBRARIAN user
    const createRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        full_name: "Staff Librarian",
        email: "staff@librarium.edu",
        password: "StaffPassword123!",
        role: "LIBRARIAN",
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = await createRes.json();
    assert.equal(createdJson.data.role, "LIBRARIAN");
    assert.ok(lastInsertedPassword.startsWith("$2a$12$") || lastInsertedPassword.startsWith("$2b$12$"));

    // Super Admin lists users
    const listRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.data.length, 2);
    assert.equal(listJson.meta.total, 2);

    // Super Admin updates role
    const roleRes = await fetch(`${baseUrl}/api/v1/admin/users/2/role`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ role: "ASSISTANT" }),
    });
    assert.equal(roleRes.status, 200);
    const roleJson = await roleRes.json();
    assert.equal(roleJson.data.role, "ASSISTANT");
  } finally {
    await stopTestServer(server);
  }
});

test("Health ready returns 503 standard error envelope when database is down", async () => {
  const app = createApp({
    dbClient: {
      async query() {
        throw new Error("DB down");
      },
    },
  });
  const { server, baseUrl } = await startTestServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/v1/health/ready`);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, "SERVICE_UNAVAILABLE");
    assert.equal(body.error.message, "Database readiness check failed");
  } finally {
    await stopTestServer(server);
  }
});
