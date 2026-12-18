process.env.NODE_ENV = "test";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  sendSuccess,
  sendPaginated,
  sendError,
} = require("../src/utils/apiResponse");
const {
  calculateDueDate,
  calculateBillableLateDays,
} = require("../src/utils/datePolicy");
const {
  normalizeIsbn,
  isValidIsbn10,
  isValidIsbn13,
  validateIsbn,
} = require("../src/utils/isbn");
const {
  sanitizeCsvCell,
  sanitizeCsvRow,
} = require("../src/utils/csvSafe");
const { recordAudit } = require("../src/services/auditService");
const {
  generateUlid,
  applyPhase1SchemaEvolution,
  backfillPhase1Data,
} = require("../src/db/migrate");

function createMockRes(requestId = "req_test_123") {
  return {
    req: { id: requestId },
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

test("apiResponse helpers emit Section 4.3 envelope shapes", () => {
  const res1 = createMockRes("req_abc");
  sendSuccess(res1, { id: 42 }, 201, { source: "unit" });
  assert.equal(res1.statusCode, 201);
  assert.equal(res1.body.success, true);
  assert.deepEqual(res1.body.data, { id: 42 });
  assert.equal(res1.body.meta.requestId, "req_abc");
  assert.equal(res1.body.meta.source, "unit");
  assert.ok(typeof res1.body.meta.timestamp === "string");

  const res2 = createMockRes("req_page");
  sendPaginated(res2, [{ id: 1 }], { page: 2, limit: 10, total: 25, sort: "id:desc" });
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.body.success, true);
  assert.deepEqual(res2.body.data, [{ id: 1 }]);
  assert.equal(res2.body.meta.page, 2);
  assert.equal(res2.body.meta.limit, 10);
  assert.equal(res2.body.meta.total, 25);
  assert.equal(res2.body.meta.totalPages, 3);
  assert.equal(res2.body.meta.sort, "id:desc");

  const res3 = createMockRes("req_err");
  sendError(res3, 409, "Copy unavailable", "BOOK_COPY_UNAVAILABLE", [
    { field: "copy_id", reason: "ISSUED" },
  ]);
  assert.equal(res3.statusCode, 409);
  assert.equal(res3.body.success, false);
  assert.deepEqual(res3.body.error, {
    code: "BOOK_COPY_UNAVAILABLE",
    message: "Copy unavailable",
    details: [{ field: "copy_id", reason: "ISSUED" }],
  });
  assert.equal(res3.body.meta.requestId, "req_err");
});

test("datePolicy.calculateDueDate skips Sundays and holidays", () => {
  // 2026-12-13 is a Sunday; +7 days from 2026-12-06 (Sun) -> 2026-12-13 (Sun) -> 2026-12-14 (Mon)
  assert.equal(calculateDueDate("2026-12-06", 7, []), "2026-12-14");

  // If Monday 2026-12-14 and Tuesday 2026-12-15 are holidays, rolls to Wednesday 2026-12-16
  assert.equal(
    calculateDueDate("2026-12-06", 7, ["2026-12-14", { holiday_date: "2026-12-15" }]),
    "2026-12-16",
  );

  // Normal weekday landing on Friday stays Friday
  assert.equal(calculateDueDate("2026-12-11", 7, []), "2026-12-18");
});

test("datePolicy.calculateBillableLateDays excludes Sundays, holidays, and graceDays", () => {
  // On or before due date -> 0
  assert.equal(calculateBillableLateDays("2026-12-10", "2026-12-10", 0, []), 0);
  assert.equal(calculateBillableLateDays("2026-12-10", "2026-12-09", 0, []), 0);

  // Due Thu 2026-12-10, returned Mon 2026-12-14:
  // Fri 11 (1), Sat 12 (2), Sun 13 (skipped), Mon 14 (3) -> 3 open late days
  assert.equal(calculateBillableLateDays("2026-12-10", "2026-12-14", 0, []), 3);

  // With 1 holiday (Sat 12) + 1 grace day -> 3 - 1 (holiday) - 1 (grace) = 1
  assert.equal(
    calculateBillableLateDays("2026-12-10", "2026-12-14", 1, ["2026-12-12"]),
    1,
  );

  // Within grace days -> 0
  assert.equal(calculateBillableLateDays("2026-12-10", "2026-12-14", 5, []), 0);
});

test("isbn utilities validate and normalize ISBN-10 and ISBN-13", () => {
  assert.equal(normalizeIsbn("978-0-13-235088-4"), "9780132350884");
  assert.equal(normalizeIsbn("0-8044-2957-x"), "080442957X");

  assert.equal(isValidIsbn10("0-306-40615-2"), true);
  assert.equal(isValidIsbn10("0-8044-2957-x"), true);
  assert.equal(isValidIsbn10("0-306-40615-3"), false);

  assert.equal(isValidIsbn13("978-0-13-235088-4"), true);
  assert.equal(isValidIsbn13("978-0-13-235088-5"), false);

  const v10 = validateIsbn("0-13-235088-2");
  assert.equal(v10.valid, true);
  assert.equal(v10.format, "ISBN-10");
  assert.equal(v10.isbn10, "0132350882");
  assert.equal(v10.isbn13, "9780132350884");

  const v13 = validateIsbn("978-0-13-235088-4");
  assert.equal(v13.valid, true);
  assert.equal(v13.format, "ISBN-13");
  assert.equal(v13.isbn13, "9780132350884");
  assert.equal(v13.isbn10, "0132350882");

  const bad = validateIsbn("invalid-isbn");
  assert.equal(bad.valid, false);
});

test("csvSafe neutralizes formula-injection prefixes and preserves primitives", () => {
  assert.equal(sanitizeCsvCell("=CMD('calc')"), "'=CMD('calc')");
  assert.equal(sanitizeCsvCell("+1+2"), "'+1+2");
  assert.equal(sanitizeCsvCell("-10"), "'-10");
  assert.equal(sanitizeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  assert.equal(sanitizeCsvCell("\tfoo"), "'\tfoo");
  assert.equal(sanitizeCsvCell("\rbar"), "'\rbar");
  assert.equal(sanitizeCsvCell(-42), -42);
  assert.equal(sanitizeCsvCell(true), true);
  assert.equal(sanitizeCsvCell(null), "");
  assert.equal(sanitizeCsvCell("Clean Code"), "Clean Code");

  assert.deepEqual(sanitizeCsvRow(["=A1", "Safe", 10]), ["'=A1", "Safe", 10]);
  assert.deepEqual(sanitizeCsvRow({ name: "@bad", count: 5 }), {
    name: "'@bad",
    count: 5,
  });
});

test("auditService.recordAudit inserts into audit_logs and no-ops if table absent", async () => {
  const calls = [];
  const fakeConn = {
    async query(sql, params) {
      calls.push({ sql, params });
      return [{ insertId: 99 }];
    },
  };

  const res = await recordAudit(
    {
      actorUserId: 1,
      actorRole: "Admin",
      action: "BOOK_CREATED",
      entityType: "books",
      entityId: 7,
      before: null,
      after: { title: "DDIA" },
      ipAddress: "127.0.0.1",
      requestId: "req_1",
    },
    fakeConn,
  );

  assert.deepEqual(res, { insertId: 99 });
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /INSERT INTO audit_logs/i);
  assert.equal(calls[0].params[2], "BOOK_CREATED");
  assert.equal(calls[0].params[4], "7");
  assert.equal(calls[0].params[6], '{"title":"DDIA"}');

  const missingTableConn = {
    async query() {
      const err = new Error("Table doesn't exist");
      err.code = "ER_NO_SUCH_TABLE";
      throw err;
    },
  };
  const noopRes = await recordAudit(
    { action: "USER_LOGIN", entityType: "users", entityId: 1 },
    missingTableConn,
  );
  assert.equal(noopRes, null);
});

test("migrate.js helpers are idempotent and backfill existing Phase 0 rows", async () => {
  const ulid1 = generateUlid();
  const ulid2 = generateUlid();
  assert.equal(ulid1.length, 26);
  assert.equal(ulid2.length, 26);
  assert.match(ulid1, /^[0-9A-HJKMNP-TV-Z]{26}$/);
  assert.notEqual(ulid1, ulid2);

  // 1. When all columns/indexes/constraints already exist, zero ALTER statements execute
  const executedAlters = [];
  const alreadyMigratedConn = {
    async query(sql) {
      if (sql.includes("INFORMATION_SCHEMA.")) {
        return [[{ 1: 1 }]];
      }
      if (sql.startsWith("ALTER TABLE")) {
        executedAlters.push(sql);
      }
      return [[]];
    },
  };
  await applyPhase1SchemaEvolution(alreadyMigratedConn, "librarium");
  assert.equal(executedAlters.length, 0);

  // 2. When nothing exists yet, ALTER TABLE statements are issued cleanly
  const missingAlters = [];
  const freshConn = {
    async query(sql) {
      if (sql.includes("INFORMATION_SCHEMA.")) {
        return [[]];
      }
      if (sql.startsWith("ALTER TABLE")) {
        missingAlters.push(sql);
      }
      return [[]];
    },
  };
  await applyPhase1SchemaEvolution(freshConn, "librarium");
  assert.ok(missingAlters.some((s) => s.includes("ALTER TABLE `users` ADD COLUMN `public_id`")));
  assert.ok(missingAlters.some((s) => s.includes("ALTER TABLE `books` ADD COLUMN `isbn_13`")));
  assert.ok(missingAlters.some((s) => s.includes("ALTER TABLE `members` ADD COLUMN `member_code`")));
  assert.ok(missingAlters.some((s) => s.includes("ALTER TABLE `borrowings` ADD COLUMN `copy_id`")));
  assert.ok(missingAlters.some((s) => s.includes("ALTER TABLE `notifications` ADD COLUMN `user_id`")));
  for (const tbl of ["users", "books", "members", "borrowings"]) {
    assert.ok(missingAlters.some((s) => s.includes(`ALTER TABLE \`${tbl}\` ADD COLUMN \`created_at\``)));
    assert.ok(missingAlters.some((s) => s.includes(`ALTER TABLE \`${tbl}\` ADD COLUMN \`updated_at\``)));
  }
  assert.ok(
    missingAlters.every((s) => !/\bAFTER\s+`?\w+`?/i.test(s)),
    "applyPhase1SchemaEvolution must not rely on AFTER column positioning",
  );

  // 3. Backfill copies, member_code, tier_id, and legacy fines
  const insertedCopies = [];
  const insertedFines = [];
  const updatedMembers = [];
  const fakeBackfillConn = {
    async query(sql, params) {
      if (sql.includes("FROM users WHERE public_id")) {
        return [[{ id: 1 }]];
      }
      if (sql.startsWith("UPDATE users SET public_id")) {
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("FROM books ORDER BY id")) {
        return [[{ id: 10, public_id: null, isbn: "978-0-13-235088-4", isbn_10: null, isbn_13: null, quantity: 3, available: 1 }]];
      }
      if (sql.includes("FROM books WHERE isbn_13")) {
        return [[]];
      }
      if (sql.startsWith("UPDATE books SET")) {
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("COUNT(*) AS total FROM book_copies")) {
        return [[{ total: 0 }]];
      }
      if (sql.startsWith("INSERT IGNORE INTO book_copies")) {
        insertedCopies.push(params);
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("FROM membership_tiers")) {
        return [[{ id: 1, code: "STUDENT" }, { id: 5, code: "STANDARD" }]];
      }
      if (sql.includes("FROM members")) {
        return [[{ id: 1, public_id: null, member_code: null, home_branch_id: null, tier_id: null, membership_type: "Student" }]];
      }
      if (sql.startsWith("UPDATE members SET")) {
        updatedMembers.push(params);
        return [{ affectedRows: 1 }];
      }
      if (sql.startsWith("UPDATE borrowings SET branch_id = 1")) {
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("FROM borrowings") && sql.includes("copy_id IS NULL")) {
        return [[{ id: 5, book_id: 10, status: "Issued" }]];
      }
      if (sql.includes("FROM book_copies bc")) {
        return [[{ id: 102 }]];
      }
      if (sql.startsWith("UPDATE borrowings SET copy_id")) {
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("LEFT JOIN fines f ON f.borrowing_id = b.id")) {
        return [[{ id: 5, member_id: 1, fine: "25.00", fine_paid: 0, return_date: null, updated_at: "2026-12-10", late_days: 5 }]];
      }
      if (sql.startsWith("INSERT INTO fines")) {
        insertedFines.push(params);
        return [{ insertId: 1 }];
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };

  await backfillPhase1Data(fakeBackfillConn);
  assert.equal(insertedCopies.length, 3);
  assert.deepEqual(insertedCopies, [
    [10, "ACC-10-1", "AVAILABLE"],
    [10, "ACC-10-2", "ISSUED"],
    [10, "ACC-10-3", "ISSUED"],
  ]);
  assert.equal(updatedMembers[0][1], "LIB-2026-00001");
  assert.equal(updatedMembers[0][2], 1);
  assert.equal(updatedMembers[0][3], 1); // STUDENT tier id
  assert.equal(insertedFines.length, 1);
  assert.equal(insertedFines[0][2], 2500); // 25.00 -> 2500 paise
  assert.equal(insertedFines[0][5], "PENDING");
});

test("003_phase1_core_ils.sql and 004_seed_phase1.sql contain required tables and seeds", () => {
  const schemaSql = fs.readFileSync(
    path.join(__dirname, "../src/db/migrations/003_phase1_core_ils.sql"),
    "utf8",
  );
  const seedSql = fs.readFileSync(
    path.join(__dirname, "../src/db/migrations/004_seed_phase1.sql"),
    "utf8",
  );

  for (const table of [
    "branches",
    "membership_tiers",
    "roles",
    "permissions",
    "role_permissions",
    "user_roles",
    "refresh_tokens",
    "book_copies",
    "holidays",
    "reservations",
    "fines",
    "payments",
    "payment_allocations",
    "audit_logs",
    "acquisition_requests",
    "acquisition_votes",
    "book_reviews",
    "announcements",
    "inventory_audits",
    "inventory_audit_scans",
  ]) {
    assert.match(
      schemaSql,
      new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${table}\\b`, "i"),
      `Missing ${table} in 003_phase1_core_ils.sql`,
    );
  }

  for (const tier of ["STUDENT", "FACULTY", "ALUMNI", "PUBLIC", "STANDARD"]) {
    assert.match(seedSql, new RegExp(`'${tier}'`));
  }
  for (const role of ["SUPER_ADMIN", "LIBRARIAN", "ASSISTANT", "FACULTY", "STUDENT", "PUBLIC"]) {
    assert.match(seedSql, new RegExp(`'${role}'`));
  }
  assert.match(seedSql, /'MAIN'/);
  assert.match(seedSql, /'audit:read'/);
  assert.match(seedSql, /INSERT IGNORE INTO user_roles/i);
});
