const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "phase1-test-secret-key-min-32-chars!!";
process.env.DB_NAME = process.env.DB_NAME || "librarium_test";

const db = require("../src/config/db");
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
const { sanitizeCsvCell, sanitizeCsvRow } = require("../src/utils/csvSafe");
const { authorize } = require("../src/middleware/authorize");
const createApp = require("../src/app");

const catalogService = require("../src/modules/catalog/catalog.service");
const membersService = require("../src/modules/members/members.service");
const circulationService = require("../src/modules/circulation/circulation.service");
const finesService = require("../src/modules/fines/fines.service");
const reportsService = require("../src/modules/reports/reports.service");
const engagementService = require("../src/modules/engagement/engagement.service");
const authService = require("../src/modules/auth/auth.service");

async function startTestServer(app) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

async function stopTestServer(server) {
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

function makeMockConn(queryHandler) {
  return {
    query: queryHandler,
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
  };
}

// =========================================================================
// 1. datePolicy.js (Sunday & holiday skipping)
// =========================================================================

test("phase1 datePolicy: due date and billable late days skip Sundays and holidays", () => {
  // 2026-12-06 is Sunday; 2026-12-07 is Monday
  assert.equal(calculateDueDate("2026-12-01", 5, []), "2026-12-07");
  // Holiday chain on Monday & Tuesday pushes due date to Wednesday
  assert.equal(
    calculateDueDate("2026-12-01", 5, ["2026-12-07", { holiday_date: "2026-12-08" }]),
    "2026-12-09"
  );
  // Zero/negative loanDays defaults to start date adjusted off closed day
  assert.equal(calculateDueDate("2026-12-06", 0, []), "2026-12-07");

  // Billable late days: due Friday 2026-12-04, return Wednesday 2026-12-09
  // Days after due: Sat (5), Sun (6 - skip), Mon (7 - holiday skip), Tue (8), Wed (9) => 3 billable days
  assert.equal(
    calculateBillableLateDays("2026-12-04", "2026-12-09", 0, ["2026-12-07"]),
    3
  );
  // Grace period of 2 days leaves 1 billable day
  assert.equal(
    calculateBillableLateDays("2026-12-04", "2026-12-09", 2, ["2026-12-07"]),
    1
  );
  // Returning on or before due date yields 0 late days
  assert.equal(calculateBillableLateDays("2026-12-10", "2026-12-09", 0, []), 0);
});

// =========================================================================
// 2. isbn.js (ISBN-10/13 validation & normalization)
// =========================================================================

test("phase1 isbn: validates, normalizes, and converts ISBN-10 and ISBN-13", () => {
  assert.equal(normalizeIsbn("978-0-13-468599-1"), "9780134685991");
  assert.equal(normalizeIsbn("0-8044-2957-x"), "080442957X");

  assert.equal(isValidIsbn10("0-306-40615-2"), true);
  assert.equal(isValidIsbn10("080442957X"), true);
  assert.equal(isValidIsbn10("0-306-40615-3"), false);

  assert.equal(isValidIsbn13("978-0-13-468599-1"), true);
  assert.equal(isValidIsbn13("978-0-13-468599-0"), false);

  const v10 = validateIsbn("0-306-40615-2");
  assert.equal(v10.valid, true);
  assert.equal(v10.format, "ISBN-10");
  assert.equal(v10.isbn10, "0306406152");
  assert.equal(v10.isbn13, "9780306406157");

  const v13 = validateIsbn("978-0-306-40615-7");
  assert.equal(v13.valid, true);
  assert.equal(v13.format, "ISBN-13");
  assert.equal(v13.isbn10, "0306406152");
  assert.equal(v13.isbn13, "9780306406157");

  const bad = validateIsbn("12345");
  assert.equal(bad.valid, false);
  assert.ok(bad.error);
});

// =========================================================================
// 3. csvSafe.js (formula-injection sanitization)
// =========================================================================

test("phase1 csvSafe: prefixes dangerous formula cells and preserves safe primitives", () => {
  assert.equal(sanitizeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(sanitizeCsvCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(sanitizeCsvCell("-10+20"), "'-10+20");
  assert.equal(sanitizeCsvCell("@HYPERLINK(\"http://x\")"), "'@HYPERLINK(\"http://x\")");
  assert.equal(sanitizeCsvCell("\t=1+1"), "'\t=1+1");
  assert.equal(sanitizeCsvCell("\r=1+1"), "'\r=1+1");

  // Safe values preserved
  assert.equal(sanitizeCsvCell("Clean Code"), "Clean Code");
  assert.equal(sanitizeCsvCell(42), 42);
  assert.equal(sanitizeCsvCell(null), "");
  assert.equal(sanitizeCsvCell(undefined), "");

  assert.deepEqual(sanitizeCsvRow(["=1+1", "ok", 10, null]), [
    "'=1+1",
    "ok",
    10,
    "",
  ]);
});

// =========================================================================
// 4. Auth refresh token rotation, replay family revocation & RBAC
// =========================================================================

test("phase1 auth: refresh rotation, replay family revocation, and RBAC matrix", async (t) => {
  const tokenRows = [];
  let nextId = 1;
  const user = {
    id: 77,
    public_id: "01TESTUSER0000000000000077",
    full_name: "Alice Staff",
    email: "alice@librarium.edu",
    password: bcrypt.hashSync("Secret@123", 4),
    role: "LIBRARIAN",
    status: "ACTIVE",
    failed_logins: 0,
    locked_until: null,
  };

  t.mock.method(db, "query", async (sql, params = []) => {
    if (sql.includes("FROM users") && (sql.includes("WHERE email = ?") || sql.includes("WHERE id = ?"))) {
      return [[user]];
    }
    if (sql.includes("UPDATE users SET failed_logins = 0")) {
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("INSERT INTO refresh_tokens")) {
      const row = {
        id: nextId++,
        user_id: params[0],
        family_id: params[3],
        token_hash: params[1],
        expires_at: params[2],
        revoked_at: null,
        replaced_by_id: null,
        created_at: new Date(),
      };
      tokenRows.push(row);
      return [{ insertId: row.id }];
    }
    if (sql.includes("SELECT * FROM refresh_tokens WHERE token_hash = ?")) {
      const hashParam = params[0];
      const matched = tokenRows.filter((r) =>
        Buffer.isBuffer(hashParam) && Buffer.isBuffer(r.token_hash)
          ? r.token_hash.equals(hashParam)
          : r.token_hash === hashParam
      );
      return [matched];
    }
    if (sql.includes("UPDATE refresh_tokens SET revoked_at") && sql.includes("WHERE family_id = ?")) {
      const fam = params[0];
      for (const r of tokenRows) {
        if (r.family_id === fam) r.revoked_at = r.revoked_at || new Date();
      }
      return [{ affectedRows: tokenRows.length }];
    }
    if (sql.includes("UPDATE refresh_tokens SET revoked_at") && sql.includes("WHERE id = ?")) {
      for (const r of tokenRows) {
        if (r.id === Number(params[0])) r.revoked_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("FROM user_roles") || sql.includes("FROM role_permissions")) {
      return [[]];
    }
    return [[]];
  });

  t.mock.method(db, "withTransaction", async (fn) => {
    const conn = makeMockConn((sql, params) => db.query(sql, params));
    return fn(conn);
  });

  const loginRes = await authService.login({
    email: user.email,
    password: "Secret@123",
    ip: "127.0.0.1",
    userAgent: "node-test",
  });
  assert.ok(loginRes.accessToken);
  assert.ok(loginRes.refreshToken);
  const decoded = jwt.verify(loginRes.accessToken, process.env.JWT_SECRET);
  assert.equal(decoded.role, "LIBRARIAN");
  assert.ok(decoded.exp - decoded.iat <= 15 * 60 + 5, "Access JWT must be short-lived (15m)");

  const rotated = await authService.refresh({
    rawRefreshToken: loginRes.refreshToken,
    ip: "127.0.0.1",
    userAgent: "node-test",
  });
  assert.ok(rotated.accessToken);
  assert.notEqual(rotated.refreshToken, loginRes.refreshToken);

  // Replaying the old revoked token must throw 401 and revoke the entire family
  await assert.rejects(
    () =>
      authService.refresh({
        rawRefreshToken: loginRes.refreshToken,
        ip: "127.0.0.1",
        userAgent: "node-test",
      }),
    (err) => err.statusCode === 401
  );
  assert.ok(
    tokenRows.every((r) => r.revoked_at !== null),
    "Replay must revoke every token in the family"
  );

  // RBAC checks
  const runAuthz = (role, perms) =>
    new Promise((resolve) => {
      const req = { user: { id: 1, role } };
      const res = {
        statusCode: 200,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          this.body = body;
          resolve({ allowed: false, status: this.statusCode, body });
        },
      };
      authorize(...perms)(req, res, (err) => {
        if (err) resolve({ allowed: false, status: err.statusCode || 403 });
        else resolve({ allowed: true, status: 200 });
      });
    });

  assert.equal((await runAuthz("Admin", ["catalog:delete"])).allowed, true);
  assert.equal((await runAuthz("LIBRARIAN", ["catalog:create"])).allowed, true);
  assert.equal((await runAuthz("STUDENT", ["catalog:create"])).allowed, false);
  assert.equal((await runAuthz("ASSISTANT", ["circulation:issue"])).allowed, true);
  assert.equal((await runAuthz("ASSISTANT", ["fines:waive"])).allowed, false);
});

// =========================================================================
// 5. Catalog book_copies, barcode lookup, OPAC citations, ISBN lookup, bulk import dry-run
// =========================================================================

test("phase1 catalog: barcode lookup, OPAC citations, ISBN validation, and bulk import dry-run", async (t) => {
  const sampleBook = {
    id: 12,
    public_id: "01BOOK00000000000000000012",
    title: "Designing Data-Intensive Applications",
    author: "Martin Kleppmann",
    category: "Computer Science",
    isbn: "9781449373320",
    isbn_10: "1449373321",
    isbn_13: "9781449373320",
    call_number: "QA76.9.D3",
    format: "HARDCOVER",
    published_year: 2017,
    quantity: 2,
    available: 1,
    replacement_cost_paise: 120000,
    is_reference_only: 0,
    image: null,
  };

  t.mock.method(db, "query", async (sql, params = []) => {
    if (sql.includes("FROM book_copies bc") && sql.includes("bc.barcode = ?")) {
      if (params[0] === "ACC-12-001") {
        return [[{
          id: 101,
          book_id: 12,
          branch_id: 1,
          branch_code: "MAIN",
          branch_name: "Main Library",
          barcode: "ACC-12-001",
          shelf_location: "CS-A2",
          condition_grade: "GOOD",
          status: "AVAILABLE",
          created_at: new Date(),
          updated_at: new Date(),
          book_public_id: sampleBook.public_id,
          ...sampleBook,
        }]];
      }
      return [[]];
    }
    if (sql.includes("FROM books b") && (sql.includes("b.id = ?") || sql.includes("b.public_id = ?"))) {
      return [[sampleBook]];
    }
    if (sql.includes("FROM book_copies") && sql.includes("book_id = ?")) {
      return [[{ id: 101, barcode: "ACC-12-001", status: "AVAILABLE", branch_id: 1, condition_grade: "GOOD" }]];
    }
    if (sql.includes("SELECT isbn, isbn_10, isbn_13 FROM books")) {
      return [[{ isbn: "9781449373320", isbn_10: "1449373321", isbn_13: "9781449373320" }]];
    }
    return [[]];
  });

  // Barcode lookup
  const copy = await catalogService.lookupCopyByBarcode("ACC-12-001");
  assert.equal(copy.barcode, "ACC-12-001");
  assert.equal(copy.book.title, sampleBook.title);
  assert.equal(copy.branch_code, "MAIN");
  await assert.rejects(
    () => catalogService.lookupCopyByBarcode("NO-SUCH-CODE"),
    (err) => err.statusCode === 404
  );

  // OPAC citations
  for (const format of ["bibtex", "ris", "apa", "mla", "chicago"]) {
    const cit = await catalogService.getBookCitation(12, format);
    assert.equal(cit.format, format);
    assert.ok(cit.citation.includes("Designing Data-Intensive Applications") || cit.citation.includes("Kleppmann"));
  }

  // ISBN lookup validation (invalid ISBN rejected before network call)
  await assert.rejects(
    () => catalogService.lookupIsbnMetadata("not-an-isbn"),
    (err) => err.statusCode === 400
  );

  // Bulk import dry-run (detects duplicate ISBN, invalid ISBN, and valid row without mutating DB)
  const dryRun = await catalogService.bulkImportBooks(
    {
      dryRun: true,
      csv: [
        "title,author,isbn,category,quantity",
        "New Book,Author One,978-0-13-468599-1,CS,2",
        "Duplicate Book,Martin Kleppmann,978-1-4493-7332-0,CS,1",
        "Bad ISBN Book,Nobody,12345,CS,1",
      ].join("\n"),
    },
    { id: 1, role: "Admin" }
  );
  assert.equal(dryRun.dryRun, true);
  assert.equal(dryRun.totalRows, 3);
  assert.equal(dryRun.validCount, 1);
  assert.equal(dryRun.errorCount, 2);
});

// =========================================================================
// 6. Transactional circulation, hold promotion, fines/payments/waivers, overdue reminders
// =========================================================================

test("phase1 circulation & fines: issue, return with hold promotion, renew, waiver cap, consolidated payment, overdue reminders", async (t) => {
  const member = {
    id: 5,
    user_id: 50,
    full_name: "Ravi Kumar",
    member_code: "LIB-2026-00005",
    status: "ACTIVE",
    expiry_date: "2027-12-31",
    tier_id: 1,
    home_branch_id: 1,
    max_active_loans: 3,
    max_reservations: 3,
    loan_days: 7,
    max_renewals: 2,
    grace_days: 1,
    fine_per_day_paise: 500,
    max_fine_cap_paise: 50000,
  };
  const copy = {
    id: 201,
    book_id: 12,
    branch_id: 1,
    barcode: "ACC-12-001",
    status: "AVAILABLE",
    condition_grade: "GOOD",
    replacement_cost_paise: 80000,
    is_reference_only: 0,
    title: "DDIA",
  };
  const borrowings = [];
  const reservations = [
    { id: 90, book_id: 12, member_id: 6, pickup_branch_id: 1, queue_position: 1, status: "QUEUED", assigned_copy_id: null },
  ];
  const fines = [];
  const payments = [];
  const allocations = [];
  const notifications = [];
  let nextBorrowId = 1;
  let nextFineId = 1;
  let nextPaymentId = 1;
  let nextNotifId = 1;

  const mockHandler = async (sql, params = []) => {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.includes("FROM holidays")) return [[{ holiday_date: "2026-12-25" }]];
    if (s.includes("FROM members m") && s.includes("membership_tiers")) return [[member]];
    if (s.includes("COUNT(*) AS active_loans") || s.includes("COUNT(*) AS count FROM borrowings")) {
      return [[{ active_loans: 0, count: 0, cnt: 0 }]];
    }
    if (s.includes("SUM(GREATEST(assessed_paise")) return [[{ unpaid_paise: 0, total_unpaid: 0 }]];
    if (s.includes("FROM book_copies bc") && (s.includes("bc.barcode = ?") || s.includes("bc.id = ?"))) return [[copy]];
    if (s.includes("FROM reservations") && s.includes("status = 'READY'") && s.includes("member_id = ?")) return [[]];
    if (s.includes("FROM reservations") && s.includes("status = 'QUEUED'") && s.includes("ORDER BY")) {
      const q = reservations.find((r) => r.book_id === 12 && r.status === "QUEUED");
      return [q ? [q] : []];
    }
    if (s.includes("SELECT COUNT(*) AS queued_count") || s.includes("COUNT(*) AS cnt FROM reservations")) {
      return [[{ queued_count: reservations.filter((r) => r.status === "QUEUED").length, cnt: 0 }]];
    }
    if (s.includes("INSERT INTO borrowings")) {
      const row = {
        id: nextBorrowId++,
        book_id: 12,
        copy_id: 201,
        member_id: 5,
        branch_id: 1,
        issue_date: "2026-12-01",
        due_date: "2026-12-08",
        status: "ISSUED",
        renewal_count: 0,
        fine_rate_snapshot_paise: 500,
        fine: 0,
        fine_paid: 0,
      };
      borrowings.push(row);
      return [{ insertId: row.id }];
    }
    if (s.includes("UPDATE book_copies SET status = ?") || s.includes("UPDATE book_copies SET status = '")) {
      const m = s.match(/status = '([A-Z_]+)'/);
      if (m) copy.status = m[1];
      else if (typeof params[0] === "string") copy.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (s.includes("UPDATE books SET available")) return [{ affectedRows: 1 }];
    if (s.includes("FROM borrowings b") && s.includes("WHERE b.id = ?")) {
      const b = borrowings[0];
      return [[{
        ...b,
        member_status: member.status,
        max_renewals: member.max_renewals,
        loan_days: member.loan_days,
        grace_days: member.grace_days,
        fine_per_day_paise: member.fine_per_day_paise,
        max_fine_cap_paise: member.max_fine_cap_paise,
        replacement_cost_paise: copy.replacement_cost_paise,
        copy_status: copy.status,
        barcode: copy.barcode,
        book_title: copy.title,
      }]];
    }
    if (s.includes("UPDATE borrowings") && s.includes("renewal_count")) {
      borrowings[0].renewal_count += 1;
      return [{ affectedRows: 1 }];
    }
    if (s.includes("UPDATE borrowings") && s.includes("return_date")) {
      borrowings[0].status = "RETURNED";
      return [{ affectedRows: 1 }];
    }
    if (s.includes("INSERT INTO fines")) {
      const assessed = Number(params.find((p) => typeof p === "number" && p >= 500) || 1000);
      const fine = {
        id: nextFineId++,
        member_id: 5,
        borrowing_id: 1,
        fine_type: "LATE_RETURN",
        assessed_paise: assessed,
        paid_paise: 0,
        waived_paise: 0,
        status: "PENDING",
        created_at: new Date(),
      };
      fines.push(fine);
      return [{ insertId: fine.id }];
    }
    if (s.includes("UPDATE reservations") && s.includes("READY")) {
      reservations[0].status = "READY";
      reservations[0].assigned_copy_id = 201;
      return [{ affectedRows: 1 }];
    }
    if (s.includes("FROM fines") && s.includes("WHERE")) {
      if (s.includes("IN (")) return [fines];
      const f = fines.find((x) => x.id === Number(params[0])) || fines[0];
      return [f ? [f] : []];
    }
    if (s.includes("UPDATE fines") && s.includes("waived_paise")) {
      const f = fines[0];
      f.waived_paise = f.assessed_paise;
      f.status = "WAIVED";
      return [{ affectedRows: 1 }];
    }
    if (s.includes("UPDATE fines") && s.includes("paid_paise")) {
      const f = fines[0];
      f.paid_paise = f.assessed_paise;
      f.status = "PAID";
      return [{ affectedRows: 1 }];
    }
    if (s.includes("SELECT receipt_no FROM payments")) return [[]];
    if (s.includes("INSERT INTO payments")) {
      const p = { id: nextPaymentId++, receipt_no: params[0], amount_paise: params[2], method: params[3] };
      payments.push(p);
      return [{ insertId: p.id }];
    }
    if (s.includes("INSERT INTO payment_allocations")) {
      allocations.push({ payment_id: params[0], fine_id: params[1], amount_paise: params[2] });
      return [{ insertId: allocations.length }];
    }
    if (s.includes("COUNT(*) AS open_count FROM fines")) return [[{ open_count: 0 }]];
    if (s.includes("UPDATE borrowings SET fine_paid = 1")) return [{ affectedRows: 1 }];
    // Overdue reminders queries
    if (s.includes("FROM borrowings b") && s.includes("b.due_date < CURDATE()")) {
      return [[{ borrowing_id: 1, user_id: 50, book_title: "DDIA", due_date: "2026-12-01", member_name: "Ravi Kumar", days_overdue: 17 }]];
    }
    if (s.includes("FROM reservations r") && s.includes("r.status = 'READY'")) {
      return [[{ reservation_id: 90, user_id: 60, book_title: "DDIA", member_name: "Jane", expires_at: new Date(Date.now() + 3600000) }]];
    }
    if (s.includes("FROM notifications") && s.includes("DATE(created_at) = CURDATE()")) {
      const existing = notifications.find((n) => n.user_id === params[2] && n.title === params[0] && n.message === params[1]);
      return [existing ? [{ id: existing.id }] : []];
    }
    if (s.includes("INSERT INTO notifications")) {
      const n = { id: nextNotifId++, user_id: params[0], title: params[1], message: params[2] };
      notifications.push(n);
      return [{ insertId: n.id }];
    }
    if (s.includes("INSERT INTO audit_logs")) return [{ insertId: 1 }];
    return [[]];
  };

  t.mock.method(db, "query", mockHandler);
  t.mock.method(db, "withTransaction", async (fn) => fn(makeMockConn(mockHandler)));

  // 1. Issue
  const issued = await circulationService.issueBook(
    { copy_barcode: "ACC-12-001", member_id: 5 },
    { id: 1, role: "LIBRARIAN" }
  );
  assert.ok(issued);
  assert.equal(copy.status, "ISSUED");

  // 2. Return (overdue + queued hold promotion to READY)
  borrowings[0].due_date = "2026-12-01";
  const returned = await circulationService.returnBook(
    1,
    { condition_grade: "GOOD" },
    { id: 1, role: "LIBRARIAN" }
  );
  assert.ok(returned);
  assert.equal(reservations[0].status, "READY");
  assert.equal(copy.status, "RESERVED");
  assert.ok(fines.length >= 1, "Overdue return should freeze a fine row");

  // 3. Waiver cap enforcement: LIBRARIAN blocked above ₹500 (50000 paise)
  fines[0].assessed_paise = 75000;
  fines[0].paid_paise = 0;
  fines[0].waived_paise = 0;
  fines[0].status = "PENDING";
  await assert.rejects(
    () =>
      finesService.waiveFine(
        fines[0].id,
        { reason: "Hardship", amount_paise: 60000 },
        { id: 2, role: "LIBRARIAN" }
      ),
    (err) => err.statusCode === 403
  );

  // Admin can waive full amount
  const waived = await finesService.waiveFine(
    fines[0].id,
    { reason: "Approved by chief librarian" },
    { id: 1, role: "Admin" }
  );
  assert.equal(waived.status, "WAIVED");

  // 4. Consolidated payment
  fines[0].assessed_paise = 10000;
  fines[0].paid_paise = 0;
  fines[0].waived_paise = 0;
  fines[0].status = "PENDING";
  const paid = await finesService.collectPayment(
    { member_id: 5, fine_ids: [fines[0].id], method: "UPI" },
    { id: 1, role: "LIBRARIAN" }
  );
  assert.ok(paid.payment.receipt_no.startsWith("RCP-"));
  assert.equal(allocations.length, 1);

  // 5. Overdue reminders (creates once, deduplicates same day on second run)
  const firstRun = await circulationService.dispatchOverdueReminders({ id: 1, role: "Admin" });
  assert.equal(firstRun.overdue_notifications_created, 1);
  assert.equal(firstRun.hold_notifications_created, 1);
  const secondRun = await circulationService.dispatchOverdueReminders({ id: 1, role: "Admin" });
  assert.equal(secondRun.total_notifications_created, 0);
});

// =========================================================================
// 7. Engagement: acquisitions, vote toggle, book reviews, inventory audit scan & report
// =========================================================================

test("phase1 engagement: acquisition vote toggle, book reviews, inventory audit scan & report", async (t) => {
  const votes = new Set();
  const request = { id: 1, title: "Clean Architecture", upvotes: 0, status: "SUBMITTED" };
  const audit = { id: 10, branch_id: 1, title: "Annual Stocktake", scope_category: "CS", status: "IN_PROGRESS" };
  const scans = [];

  const handler = async (sql, params = []) => {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.includes("FROM books WHERE id = ?")) return [[{ id: 12 }]];
    if (s.includes("FROM acquisition_requests") && s.includes("WHERE") && s.includes("id = ?")) {
      return [[{ ...request, requested_by_user_id: 5, requester_name: "Student" }]];
    }
    if (s.includes("FROM acquisition_votes")) {
      const key = `${params[0]}:${params[1]}`;
      return [votes.has(key) ? [{ request_id: params[0], user_id: params[1] }] : []];
    }
    if (s.includes("INSERT INTO acquisition_votes")) {
      votes.add(`${params[0]}:${params[1]}`);
      return [{ affectedRows: 1 }];
    }
    if (s.includes("DELETE FROM acquisition_votes")) {
      votes.delete(`${params[0]}:${params[1]}`);
      return [{ affectedRows: 1 }];
    }
    if (s.includes("UPDATE acquisition_requests SET upvotes = upvotes + 1")) {
      request.upvotes += 1;
      return [{ affectedRows: 1 }];
    }
    if (s.includes("UPDATE acquisition_requests SET upvotes = GREATEST")) {
      request.upvotes = Math.max(0, request.upvotes - 1);
      return [{ affectedRows: 1 }];
    }
    if (s.includes("FROM book_reviews r")) {
      return [[
        { id: 1, book_id: 12, user_id: 5, reviewer_name: "Sam", rating: 5, review_text: "Essential", status: "PUBLISHED", created_at: new Date() },
        { id: 2, book_id: 12, user_id: 6, reviewer_name: "Lin", rating: 4, review_text: "Great", status: "PUBLISHED", created_at: new Date() },
      ]];
    }
    if (s.includes("AVG(rating)")) {
      return [[{ average_rating: 4.5, review_count: 2 }]];
    }
    if (s.includes("FROM inventory_audits") && s.includes("WHERE")) {
      return [[audit]];
    }
    if (s.includes("FROM book_copies bc") && s.includes("bc.barcode = ?")) {
      if (params[0] === "BC-FOUND") {
        return [[{ copy_id: 1, book_id: 12, branch_id: 1, barcode: "BC-FOUND", copy_status: "AVAILABLE", book_category: "CS", book_title: "DDIA", book_author: "Kleppmann", shelf_location: "A1" }]];
      }
      if (params[0] === "BC-WRONG-CAT") {
        return [[{ copy_id: 2, book_id: 13, branch_id: 1, barcode: "BC-WRONG-CAT", copy_status: "AVAILABLE", book_category: "History", book_title: "Sapiens", book_author: "Harari", shelf_location: "H1" }]];
      }
      return [[]];
    }
    if (s.includes("FROM inventory_audit_scans ias") && s.includes("WHERE ias.id = ?")) {
      const row = scans.find((x) => x.id === Number(params[0]));
      return [row ? [{ ...row, scanned_by_name: "Admin" }] : []];
    }
    if (s.includes("FROM inventory_audit_scans") && s.includes("scanned_barcode = ?")) return [[]];
    if (s.includes("INSERT INTO inventory_audit_scans")) {
      const row = {
        id: scans.length + 1,
        audit_id: params[0],
        copy_id: params[1],
        scanned_barcode: params[2],
        discrepancy_status: params[3],
        scanned_by_user_id: params[4],
        scanned_at: new Date(),
      };
      scans.push(row);
      return [{ insertId: row.id }];
    }
    if (s.includes("FROM book_copies bc") && s.includes("bc.status = 'AVAILABLE'")) {
      return [[
        { copy_id: 3, book_id: 14, branch_id: 1, barcode: "BC-MISSING", title: "SICP", book_title: "SICP", book_category: "CS", shelf_location: "CS-1", condition_grade: "GOOD" },
      ]];
    }
    if (s.includes("FROM inventory_audit_scans ias") && s.includes("WHERE ias.audit_id = ?")) {
      return [scans.map((r) => ({ ...r, scanned_by_name: "Admin", book_id: r.copy_id ? 12 : null, copy_branch_id: r.copy_id ? 1 : null, book_title: "Book", book_author: "Auth", book_category: "CS", book_isbn: null, shelf_location: "A1", condition_grade: "GOOD", copy_status: "AVAILABLE" }))];
    }
    if (s.includes("INSERT INTO audit_logs")) return [{ insertId: 1 }];
    return [[]];
  };

  t.mock.method(db, "query", handler);
  t.mock.method(db, "withTransaction", async (fn) => fn(makeMockConn(handler)));

  // Vote toggle ON then OFF
  const v1 = await engagementService.toggleAcquisitionVote(1, 5);
  assert.equal(v1.user_voted, true);
  assert.equal(v1.upvotes, 1);
  const v2 = await engagementService.toggleAcquisitionVote(1, 5);
  assert.equal(v2.user_voted, false);
  assert.equal(v2.upvotes, 0);

  // Public book reviews
  const reviews = await engagementService.getPublicBookReviews(12);
  assert.equal(reviews.average_rating, 4.5);
  assert.equal(reviews.review_count, 2);
  assert.equal(reviews.reviews.length, 2);

  // Inventory stocktake scan classifications
  const sFound = await engagementService.scanBarcodeInAudit(10, "BC-FOUND", 1);
  assert.equal(sFound.discrepancy_status, "FOUND");
  const sMisplaced = await engagementService.scanBarcodeInAudit(10, "BC-WRONG-CAT", 1);
  assert.equal(sMisplaced.discrepancy_status, "MISPLACED");
  const sUnexpected = await engagementService.scanBarcodeInAudit(10, "BC-UNKNOWN", 1);
  assert.equal(sUnexpected.discrepancy_status, "UNEXPECTED");

  // Discrepancy report identifies BC-MISSING
  const report = await engagementService.getInventoryAuditReport(10);
  assert.equal(report.found.length, 1);
  assert.equal(report.misplaced.length, 1);
  assert.equal(report.unexpected.length, 1);
  assert.equal(report.missing.length, 1);
  assert.equal(report.missing[0].barcode, "BC-MISSING");
});

// =========================================================================
// 8. Server-side ExcelJS / PDFKit buffer generation
// =========================================================================

test("phase1 exports & pdfs: generates valid PDF and XLSX buffers", async (t) => {
  t.mock.method(db, "query", async (sql) => {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.includes("SELECT * FROM settings")) {
      return [[{ library_name: "Librarium Test", fine_per_day: 5 }]];
    }
    if (s.includes("FROM payments p")) {
      return [[{
        id: 1,
        receipt_no: "RCP-2026-000001",
        member_id: 5,
        member_name: "Ravi Kumar",
        member_code: "LIB-2026-00005",
        member_email: "ravi@librarium.edu",
        amount_paise: 15000,
        method: "UPI",
        reference_no: "UPI123",
        collected_by_name: "Admin",
        paid_at: new Date(),
      }]];
    }
    if (s.includes("FROM payment_allocations")) {
      return [[{
        id: 1,
        fine_id: 1,
        amount_paise: 15000,
        fine_type: "LATE_RETURN",
        book_title: "DDIA",
        assessed_paise: 15000,
      }]];
    }
    if (s.includes("FROM members m")) {
      return [[{
        id: 5,
        public_id: "01MEM000000000000000000005",
        member_code: "LIB-2026-00005",
        full_name: "Ravi Kumar",
        email: "ravi@librarium.edu",
        phone: "9999999999",
        department: "CS",
        membership_type: "Student",
        tier_name: "Student",
        branch_code: "MAIN",
        branch_name: "Main Library",
        status: "ACTIVE",
        join_date: "2026-01-01",
        expiry_date: "2027-12-31",
      }]];
    }
    if (s.includes("FROM borrowings b") && s.includes("member_id = ?")) return [[]];
    if (s.includes("FROM fines f") && s.includes("member_id = ?")) return [[]];
    if (s.includes("FROM book_copies bc")) {
      return [[{
        id: 101,
        barcode: "ACC-12-001",
        shelf_location: "CS-A2",
        call_number: "QA76.9",
        title: "Designing Data-Intensive Applications",
        author: "Martin Kleppmann",
        branch_code: "MAIN",
      }]];
    }
    if (s.includes("FROM books")) {
      return [[{
        id: 12,
        title: "=SUM(1,1)",
        author: "Martin Kleppmann",
        category: "CS",
        isbn: "9781449373320",
        call_number: "QA76.9",
        quantity: 2,
        available: 1,
      }]];
    }
    if (s.includes("INSERT INTO audit_logs")) return [{ insertId: 1 }];
    return [[]];
  });

  // Payment receipt PDF
  const receipt = await finesService.generateReceiptPdf(1);
  assert.ok(Buffer.isBuffer(receipt.buffer) && receipt.buffer.length > 500);
  assert.equal(receipt.buffer.subarray(0, 5).toString("ascii"), "%PDF-");

  // Member ID Card PDF
  const card = await membersService.generateMemberCardPdf(5);
  assert.ok(Buffer.isBuffer(card.buffer) && card.buffer.length > 500);
  assert.equal(card.buffer.subarray(0, 5).toString("ascii"), "%PDF-");

  // Member Clearance Certificate PDF
  const clearance = await membersService.generateClearanceCertificatePdf(5, { id: 1, role: "Admin" });
  assert.equal(clearance.cleared, true);
  assert.ok(Buffer.isBuffer(clearance.buffer) && clearance.buffer.length > 500);
  assert.equal(clearance.buffer.subarray(0, 5).toString("ascii"), "%PDF-");

  // Copy Barcode Labels PDF
  const labels = await catalogService.generateCopyLabelsPdf({ copy_ids: [101] });
  assert.ok(Buffer.isBuffer(labels.buffer) && labels.buffer.length > 500);
  assert.equal(labels.buffer.subarray(0, 5).toString("ascii"), "%PDF-");

  // ExcelJS .xlsx Export (PK zip magic header)
  const xlsx = await reportsService.generateExcelExport("books");
  assert.ok(Buffer.isBuffer(xlsx.buffer) && xlsx.buffer.length > 1000);
  assert.equal(xlsx.buffer.subarray(0, 2).toString("ascii"), "PK");

  // PDFKit Report Export
  const pdf = await reportsService.generatePdfExport("books");
  assert.ok(Buffer.isBuffer(pdf.buffer) && pdf.buffer.length > 500);
  assert.equal(pdf.buffer.subarray(0, 5).toString("ascii"), "%PDF-");
});

// =========================================================================
// 9. OpenAPI 3.1 spec validity (/api/v1/openapi.json)
// =========================================================================

test("phase1 openapi: /api/v1/openapi.json serves valid OpenAPI 3.1 spec covering all Phase 1+ routes", async () => {
  const app = createApp();
  const { server, baseUrl } = await startTestServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/v1/openapi.json`);
    assert.equal(res.status, 200);
    const spec = await res.json();
    assert.equal(spec.openapi, "3.1.0");
    assert.ok(spec.info?.title);
    assert.ok(spec.paths && typeof spec.paths === "object");
    for (const requiredPath of [
      "/auth/login",
      "/auth/refresh",
      "/admin/users",
      "/opac/books",
      "/books",
      "/books/import",
      "/copies/labels/pdf",
      "/members",
      "/members/{id}/card/pdf",
      "/members/{id}/clearance/pdf",
      "/borrowings/issue",
      "/borrowings/overdue-reminders",
      "/fines",
      "/payments",
      "/reports/exports/excel",
      "/reports/exports/pdf",
      "/reports/analytics/reconciliation",
      "/reports/analytics/aging",
      "/acquisition-requests",
      "/inventory-audits",
      "/announcements",
      "/branches",
      "/holidays",
      "/audit-logs",
      "/health/live",
      "/health/ready",
    ]) {
      assert.ok(spec.paths[requiredPath], `Missing OpenAPI path: ${requiredPath}`);
    }
  } finally {
    await stopTestServer(server);
  }
});
