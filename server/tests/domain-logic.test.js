process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_for_domain_logic_suite";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

const db = require("../src/config/db");
const createApp = require("../src/app");
const bookRoutes = require("../src/routes/bookRoutes");
const borrowController = require("../src/controllers/borrowController");
const memberController = require("../src/controllers/memberController");
const fineController = require("../src/controllers/fineController");
const reportService = require("../src/services/reportService");
const activityService = require("../src/services/activityService");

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

function createMockResponse() {
  return {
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
}

test("RBAC across books, members, borrowings, and fines routes (public GET /books/:id, auth on reads, Admin on mutations)", async (t) => {
  t.mock.method(db, "query", async (sql) => {
    if (sql.includes("FROM books WHERE id=?")) {
      return [[{ id: 1, title: "Clean Code", author: "Robert C. Martin", available: 2, quantity: 3 }]];
    }
    if (sql.includes("FROM books ORDER BY")) {
      return [[{ id: 1, title: "Clean Code" }]];
    }
    if (sql.includes("FROM members ORDER BY")) {
      return [[{ id: 1, full_name: "Alice" }]];
    }
    if (sql.includes("FROM borrowings")) {
      return [[]];
    }
    return [[]];
  });

  const app = createApp();
  const { server, baseUrl } = await startTestServer(app);
  const studentToken = signToken({ id: 10, role: "Student" });
  const adminToken = signToken({ id: 1, role: "Admin" });

  try {
    // Public QR book endpoint works without auth
    const publicBookRes = await fetch(`${baseUrl}/api/books/1`);
    assert.equal(publicBookRes.status, 200);
    const publicBook = await publicBookRes.json();
    assert.equal(publicBook.title, "Clean Code");

    // Unauthenticated reads fail with 401
    for (const ep of ["/api/books", "/api/members", "/api/borrowings", "/api/fines"]) {
      const res = await fetch(`${baseUrl}${ep}`);
      assert.equal(res.status, 401, `Expected 401 on unauthenticated GET ${ep}`);
    }

    // Authenticated Student can read lists
    for (const ep of ["/api/books", "/api/members", "/api/borrowings", "/api/fines"]) {
      const res = await fetch(`${baseUrl}${ep}`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.equal(res.status, 200, `Expected 200 on Student GET ${ep}`);
    }

    // Student gets 403 on all Admin mutations
    const adminMutations = [
      { method: "POST", path: "/api/books", body: { title: "X", author: "Y", quantity: 1 } },
      { method: "PUT", path: "/api/books/1", body: { title: "X", author: "Y", quantity: 1 } },
      { method: "DELETE", path: "/api/books/1" },
      { method: "POST", path: "/api/members", body: { full_name: "Bob", email: "bob@example.com" } },
      { method: "PUT", path: "/api/members/1", body: { full_name: "Bob", email: "bob@example.com" } },
      { method: "DELETE", path: "/api/members/1" },
      { method: "POST", path: "/api/borrowings/issue", body: { member_id: 1, book_id: 1 } },
      { method: "PUT", path: "/api/borrowings/return/1" },
      { method: "PUT", path: "/api/fines/pay/1" },
    ];

    for (const reqSpec of adminMutations) {
      const res = await fetch(`${baseUrl}${reqSpec.path}`, {
        method: reqSpec.method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: reqSpec.body ? JSON.stringify(reqSpec.body) : undefined,
      });
      assert.equal(
        res.status,
        403,
        `Expected 403 on Student ${reqSpec.method} ${reqSpec.path}`,
      );
    }

    // Admin validation check on book payload (negative quantity -> 400)
    const badBookRes = await fetch(`${baseUrl}/api/books`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ title: "Test", author: "Auth", quantity: -1 }),
    });
    assert.equal(badBookRes.status, 400);
  } finally {
    await stopTestServer(server);
  }
});

test("GET /api/fines is a pure read: executes zero DB writes, keeps returned/paid fines frozen, and computes overdue Issued fines", async (t) => {
  const executedSql = [];

  t.mock.method(db, "query", async (sql) => {
    executedSql.push(sql.trim());
    if (sql.includes("SELECT fine_per_day FROM settings")) {
      return [[{ fine_per_day: 12 }]];
    }
    if (sql.includes("FROM borrowings")) {
      return [
        [
          {
            id: 1,
            title: "Returned Book",
            full_name: "Alice",
            issue_date: "2026-01-01",
            due_date: "2026-01-08",
            return_date: "2026-01-10",
            status: "Returned",
            fine: 10,
            fine_paid: 0,
            late_days: 2,
          },
          {
            id: 2,
            title: "Paid Unreturned Book",
            full_name: "Bob",
            issue_date: "2026-01-01",
            due_date: "2026-01-08",
            return_date: null,
            status: "Issued",
            fine: 25,
            fine_paid: 1,
            late_days: 15,
          },
          {
            id: 3,
            title: "Overdue Active Book",
            full_name: "Charlie",
            issue_date: "2026-02-01",
            due_date: "2026-02-08",
            return_date: null,
            status: "Issued",
            fine: 0,
            fine_paid: 0,
            late_days: 4,
          },
          {
            id: 4,
            title: "On Time Active Book",
            full_name: "Dana",
            issue_date: "2026-02-10",
            due_date: "2026-02-20",
            return_date: null,
            status: "Issued",
            fine: 0,
            fine_paid: 0,
            late_days: 0,
          },
        ],
      ];
    }
    throw new Error(`Unexpected SQL query in GET /api/fines: ${sql}`);
  });

  const req = {};
  const res = createMockResponse();
  await fineController.getFines(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(executedSql.length, 2);
  for (const sql of executedSql) {
    assert.equal(/\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP)\b/i.test(sql), false);
  }

  assert.equal(res.body.length, 4);
  assert.equal(res.body[0].fine, 10); // Returned stays frozen at 10 (not 2 * 12)
  assert.equal(res.body[1].fine, 25); // Paid stays frozen at 25 (not 15 * 12)
  assert.equal(res.body[2].fine, 48); // Unreturned overdue = 4 * 12
  assert.equal(res.body[3].fine, 0); // On-time = 0
});

test("fineController.payFine runs in transaction with FOR UPDATE, freezes active fine, and rejects already-paid or zero-fine", async (t) => {
  t.mock.method(activityService, "addActivity", async () => {});

  const updates = [];
  t.mock.method(db, "withTransaction", async (fn) => {
    const conn = {
      async query(sql, params) {
        if (sql.includes("FROM borrowings") && sql.includes("FOR UPDATE")) {
          if (params[0] === "10") {
            return [[{ id: 10, status: "Issued", fine: 0, fine_paid: 0, late_days: 3, title: "Dune", full_name: "Paul" }]];
          }
          if (params[0] === "11") {
            return [[{ id: 11, status: "Returned", fine: 20, fine_paid: 1, late_days: 4, title: "Dune", full_name: "Paul" }]];
          }
          if (params[0] === "12") {
            return [[{ id: 12, status: "Issued", fine: 0, fine_paid: 0, late_days: 0, title: "Dune", full_name: "Paul" }]];
          }
          return [[]];
        }
        if (sql.includes("SELECT fine_per_day FROM settings")) {
          return [[{ fine_per_day: 7 }]];
        }
        if (sql.includes("UPDATE borrowings")) {
          updates.push(params);
          return [{ affectedRows: 1 }];
        }
        throw new Error(`Unexpected SQL: ${sql}`);
      },
    };
    return fn(conn);
  });

  // Valid active overdue fine settlement
  const resOk = createMockResponse();
  await fineController.payFine({ params: { id: "10" } }, resOk);
  assert.equal(resOk.statusCode, 200);
  assert.equal(resOk.body.fine, 21); // 3 * 7
  assert.deepEqual(updates, [[21, "10"]]);

  // Already paid -> 400
  const resPaid = createMockResponse();
  await fineController.payFine({ params: { id: "11" } }, resPaid);
  assert.equal(resPaid.statusCode, 400);

  // Zero fine -> 400
  const resZero = createMockResponse();
  await fineController.payFine({ params: { id: "12" } }, resZero);
  assert.equal(resZero.statusCode, 400);
});

test("borrowController.issueBook reads settings (borrow_days, max_books), locks rows, and blocks unavailable or at-limit members", async (t) => {
  t.mock.method(activityService, "addActivity", async () => {});

  const scenarioState = {
    bookAvailable: 2,
    activeLoans: 1,
    borrowDays: 14,
    maxBooks: 2,
    queries: [],
  };

  t.mock.method(db, "withTransaction", async (fn) => {
    const conn = {
      async query(sql, params) {
        scenarioState.queries.push({ sql, params });
        if (sql.includes("FROM books") && sql.includes("FOR UPDATE")) {
          return [[{ id: 1, title: "SICP", available: scenarioState.bookAvailable }]];
        }
        if (sql.includes("FROM members") && sql.includes("FOR UPDATE")) {
          return [[{ id: 5, full_name: "Grace Hopper" }]];
        }
        if (sql.includes("SELECT borrow_days, max_books FROM settings")) {
          return [[{ borrow_days: scenarioState.borrowDays, max_books: scenarioState.maxBooks }]];
        }
        if (sql.includes("SELECT COUNT(*) AS total")) {
          return [[{ total: scenarioState.activeLoans }]];
        }
        if (sql.includes("INSERT INTO borrowings")) {
          return [{ insertId: 77 }];
        }
        if (sql.includes("UPDATE books")) {
          return [{ affectedRows: 1 }];
        }
        throw new Error(`Unexpected SQL: ${sql}`);
      },
    };
    return fn(conn);
  });

  // 1. Successful checkout with borrow_days = 14
  const resSuccess = createMockResponse();
  await borrowController.issueBook({ body: { member_id: 5, book_id: 1 } }, resSuccess);
  assert.equal(resSuccess.statusCode, 201);
  assert.equal(resSuccess.body.id, 77);
  const insertCall = scenarioState.queries.find((q) => q.sql.includes("INSERT INTO borrowings"));
  assert.ok(insertCall);
  const [, , issueDate, dueDate] = insertCall.params;
  const diffDays = Math.round((dueDate - issueDate) / 86400000);
  assert.equal(diffDays, 14);
  assert.ok(scenarioState.queries.some((q) => q.sql.includes("UPDATE books") && q.sql.includes("available - 1")));

  // 2. Block when book available <= 0
  scenarioState.bookAvailable = 0;
  const resUnavailable = createMockResponse();
  await borrowController.issueBook({ body: { member_id: 5, book_id: 1 } }, resUnavailable);
  assert.equal(resUnavailable.statusCode, 400);
  assert.match(resUnavailable.body.message, /not available/i);

  // 3. Block when active loans >= max_books
  scenarioState.bookAvailable = 2;
  scenarioState.activeLoans = 2;
  const resLimit = createMockResponse();
  await borrowController.issueBook({ body: { member_id: 5, book_id: 1 } }, resLimit);
  assert.equal(resLimit.statusCode, 400);
  assert.match(resLimit.body.message, /maximum borrowing limit of 2/i);
});

test("borrowController.returnBook uses transaction, blocks duplicate returns, freezes fine from settings, and restores stock", async (t) => {
  t.mock.method(activityService, "addActivity", async () => {});

  const queries = [];
  let borrowRow = {
    id: 33,
    book_id: 9,
    title: "DDIA",
    full_name: "Martin",
    status: "Issued",
    fine: 0,
    fine_paid: 0,
    late_days: 5,
  };

  t.mock.method(db, "withTransaction", async (fn) => {
    const conn = {
      async query(sql, params) {
        queries.push({ sql, params });
        if (sql.includes("FROM borrowings") && sql.includes("FOR UPDATE")) {
          return [[borrowRow]];
        }
        if (sql.includes("SELECT fine_per_day FROM settings")) {
          return [[{ fine_per_day: 8 }]];
        }
        if (sql.includes("UPDATE borrowings")) {
          return [{ affectedRows: 1 }];
        }
        if (sql.includes("UPDATE books")) {
          return [{ affectedRows: 1 }];
        }
        throw new Error(`Unexpected SQL: ${sql}`);
      },
    };
    return fn(conn);
  });

  const resReturn = createMockResponse();
  await borrowController.returnBook({ params: { id: "33" } }, resReturn);
  assert.equal(resReturn.statusCode, 200);
  assert.equal(resReturn.body.fine, 40); // 5 * 8
  assert.ok(queries.some((q) => q.sql.includes("UPDATE borrowings") && q.params[0] === 40));
  assert.ok(queries.some((q) => q.sql.includes("UPDATE books") && q.sql.includes("available + 1")));

  // Duplicate return blocked
  borrowRow = { ...borrowRow, status: "Returned" };
  const resDuplicate = createMockResponse();
  await borrowController.returnBook({ params: { id: "33" } }, resDuplicate);
  assert.equal(resDuplicate.statusCode, 400);
  assert.match(resDuplicate.body.message, /already returned/i);
});

test("memberController.deleteMember blocks deletion on active loans or unpaid fines, and allows clean member deletion", async (t) => {
  t.mock.method(activityService, "addActivity", async () => {});

  let borrowStatus = { activeLoans: 1, unpaidFines: 0 };
  let deletedIds = [];

  t.mock.method(db, "query", async (sql, params) => {
    if (sql.includes("SELECT id, full_name FROM members")) {
      return [[{ id: 4, full_name: "Test Patron" }]];
    }
    if (sql.includes("AS activeLoans")) {
      return [[borrowStatus]];
    }
    if (sql.includes("DELETE FROM members")) {
      deletedIds.push(params[0]);
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Unexpected SQL: ${sql}`);
  });

  // Active loan blocks delete
  const resActive = createMockResponse();
  await memberController.deleteMember({ params: { id: "4" } }, resActive);
  assert.equal(resActive.statusCode, 400);
  assert.match(resActive.body.message, /active issued borrowings/i);
  assert.equal(deletedIds.length, 0);

  // Unpaid fine blocks delete
  borrowStatus = { activeLoans: 0, unpaidFines: 2 };
  const resUnpaid = createMockResponse();
  await memberController.deleteMember({ params: { id: "4" } }, resUnpaid);
  assert.equal(resUnpaid.statusCode, 400);
  assert.match(resUnpaid.body.message, /unpaid fines/i);
  assert.equal(deletedIds.length, 0);

  // Clean delete succeeds
  borrowStatus = { activeLoans: 0, unpaidFines: 0 };
  const resClean = createMockResponse();
  await memberController.deleteMember({ params: { id: "4" } }, resClean);
  assert.equal(resClean.statusCode, 200);
  assert.deepEqual(deletedIds, ["4"]);
});

test("bookRoutes Multer upload filter and limits reject non-images and mismatched extensions", async () => {
  assert.equal(bookRoutes.upload.limits.fileSize, 2 * 1024 * 1024);

  const checkFilter = (mimetype, originalname) =>
    new Promise((resolve) => {
      bookRoutes.fileFilter({}, { mimetype, originalname }, (err, accepted) => {
        resolve({ err, accepted });
      });
    });

  // Valid image types
  for (const [mime, name] of [
    ["image/jpeg", "cover.jpg"],
    ["image/jpeg", "cover.jpeg"],
    ["image/png", "cover.png"],
    ["image/webp", "cover.webp"],
  ]) {
    const res = await checkFilter(mime, name);
    assert.equal(res.err, null);
    assert.equal(res.accepted, true);
  }

  // Rejected MIME or extension mismatches
  for (const [mime, name] of [
    ["application/pdf", "malicious.pdf"],
    ["text/plain", "script.txt"],
    ["image/svg+xml", "xss.svg"],
    ["application/octet-stream", "payload.exe"],
    ["image/jpeg", "fake.exe"],
    ["image/png", "spoofed.jpg"],
  ]) {
    const res = await checkFilter(mime, name);
    assert.ok(res.err);
    assert.equal(res.err.statusCode, 400);
    assert.equal(res.accepted, false);
  }

  // End-to-end HTTP multipart upload rejection
  const app = createApp();
  const { server, baseUrl } = await startTestServer(app);
  const adminToken = signToken({ id: 1, role: "Admin" });

  try {
    const form = new FormData();
    form.append("title", "Test Book");
    form.append("author", "Test Author");
    form.append("quantity", "3");
    form.append(
      "image",
      new Blob(["not an image"], { type: "text/plain" }),
      "exploit.txt",
    );

    const res = await fetch(`${baseUrl}/api/books`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /JPEG, PNG, and WebP/i);
  } finally {
    await stopTestServer(server);
  }
});

test("reportService sanitizes spreadsheet formula payloads and computes read-only overdue report", async (t) => {
  assert.equal(reportService.sanitizeCell("=CMD()"), "'=CMD()");
  assert.equal(reportService.sanitizeCell("+1+1"), "'+1+1");
  assert.equal(reportService.sanitizeCell("-2+3"), "'-2+3");
  assert.equal(reportService.sanitizeCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  assert.equal(reportService.sanitizeCell("Safe Title"), "Safe Title");
  assert.equal(reportService.sanitizeCell(42), 42);

  const sanitizedObj = reportService.sanitizeRow({
    title: "=HYPERLINK(\"http://evil\")",
    fine: 15,
  });
  assert.equal(sanitizedObj.title, "'=HYPERLINK(\"http://evil\")");
  assert.equal(sanitizedObj.fine, 15);

  t.mock.method(db, "query", async (sql) => {
    if (sql.includes("SELECT fine_per_day FROM settings")) {
      return [[{ fine_per_day: 6 }]];
    }
    if (sql.includes("FROM borrowings")) {
      return [
        [
          {
            id: 2,
            title: "Overdue Title",
            full_name: "Patron",
            email: "p@example.com",
            issue_date: "2026-01-01",
            due_date: "2026-01-08",
            late_days: 5,
          },
        ],
      ];
    }
    return [[]];
  });

  const overdue = await reportService.getOverdueReport();
  assert.equal(overdue.length, 1);
  assert.equal(overdue[0].accrued_fine, 30);
});
