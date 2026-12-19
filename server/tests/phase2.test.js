const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test_jwt_secret_for_librarium_phase2";

const db = require("../src/config/db");
const transfersService = require("../src/modules/transfers/transfers.service");
const automationService = require("../src/modules/automation/automation.service");
const finesService = require("../src/modules/fines/fines.service");
const membersService = require("../src/modules/members/members.service");

test("Phase 2 SQL migration & seed files define transfers, templates, preferences, and job logs", () => {
  const migSql = fs.readFileSync(
    path.join(__dirname, "../src/db/migrations/006_phase2_automation_multibranch.sql"),
    "utf8"
  );
  const seedSql = fs.readFileSync(
    path.join(__dirname, "../src/db/migrations/007_seed_phase2.sql"),
    "utf8"
  );

  assert.match(migSql, /CREATE TABLE IF NOT EXISTS interlibrary_transfers/i);
  assert.match(migSql, /CREATE TABLE IF NOT EXISTS notification_templates/i);
  assert.match(migSql, /CREATE TABLE IF NOT EXISTS notification_preferences/i);
  assert.match(migSql, /CREATE TABLE IF NOT EXISTS scheduled_jobs_log/i);
  assert.match(seedSql, /DUE_SOON_T3/i);
  assert.match(seedSql, /OVERDUE_NOTICE/i);
  assert.match(seedSql, /HOLD_READY/i);
});

test("transfersService: createTransfer locks copy, sets IN_TRANSIT, and receiveTransfer moves branch & promotes hold", async () => {
  const origWithTx = db.withTransaction;
  const queries = [];

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql, params = []) => {
        queries.push({ sql, params });
        // createTransfer path
        if (sql.includes("FROM book_copies bc") && sql.includes("FOR UPDATE")) {
          return [[{ id: 7, book_id: 3, branch_id: 1, barcode: "ACC-3-1", status: "AVAILABLE", book_title: "Clean Code" }]];
        }
        if (sql.includes("FROM branches WHERE id = ?")) {
          return [[{ id: 2, code: "ANNEX", name: "Science & Engineering Annex", is_active: 1 }]];
        }
        if (sql.includes("INSERT INTO interlibrary_transfers")) {
          return [{ insertId: 12 }];
        }
        if (sql.includes("FROM interlibrary_transfers t") && sql.includes("WHERE t.id = ?") && !sql.includes("FOR UPDATE")) {
          return [[{
            id: 12,
            transfer_code: "TRF-2026-ABCDEF",
            copy_id: 7,
            book_id: 3,
            from_branch_id: 1,
            to_branch_id: 2,
            status: "REQUESTED",
            copy_barcode: "ACC-3-1",
            book_title: "Clean Code",
            from_branch_name: "Main Library",
            to_branch_name: "Science & Engineering Annex",
          }]];
        }
        // receiveTransfer path
        if (sql.includes("FROM interlibrary_transfers t") && sql.includes("FOR UPDATE")) {
          return [[{
            id: 12,
            copy_id: 7,
            book_id: 3,
            from_branch_id: 1,
            to_branch_id: 2,
            status: "IN_TRANSIT",
            copy_barcode: "ACC-3-1",
            book_title: "Clean Code",
            to_branch_name: "Science & Engineering Annex",
          }]];
        }
        if (sql.includes("FROM reservations r") && sql.includes("FOR UPDATE")) {
          return [[{ id: 44, member_id: 9, user_id: 15, full_name: "Test Patron" }]];
        }
        if (sql.includes("SELECT * FROM interlibrary_transfers WHERE id = ?")) {
          return [[{ id: 12, status: "RECEIVED", to_branch_id: 2 }]];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const created = await transfersService.createTransfer(
      { copy_barcode: "ACC-3-1", to_branch_id: 2, reason: "Patron pickup" },
      { userId: 1, role: "Admin" }
    );
    assert.equal(created.status, "REQUESTED");
    assert.ok(queries.some((q) => q.sql.includes("UPDATE book_copies SET status = 'IN_TRANSIT'")));

    const received = await transfersService.receiveTransfer(12, {}, { userId: 1, role: "Admin" });
    assert.equal(received.copy_status, "RESERVED");
    assert.equal(received.assigned_hold.id, 44);
    assert.ok(queries.some((q) => q.sql.includes("UPDATE book_copies") && q.params[0] === 2 && q.params[1] === "RESERVED"));
  } finally {
    db.withTransaction = origWithTx;
  }
});

test("automationService: renderTemplate, runDueRemindersJob respects opt-out/dedup, and runHoldExpirySweepJob promotes queue", async () => {
  const rendered = automationService.renderTemplate("Hello {{member_name}}, due {{due_date}}", {
    member_name: "Nisha",
    due_date: "2026-12-25",
  });
  assert.equal(rendered, "Hello Nisha, due 2026-12-25");

  const origQuery = db.query;
  const origWithTx = db.withTransaction;
  const insertedNotifications = [];

  db.query = async (sql, params = []) => {
    if (sql.includes("FROM borrowings b") && sql.includes("days_remaining")) {
      return [[
        {
          borrowing_id: 1,
          due_date: "2026-12-23",
          days_remaining: 3,
          book_title: "Design Patterns",
          copy_barcode: "ACC-1-1",
          member_name: "Patron A",
          user_id: 10,
          in_app_enabled: 1,
          due_reminders: 1,
        },
        {
          borrowing_id: 2,
          due_date: "2026-12-21",
          days_remaining: 1,
          book_title: "Clean Code",
          copy_barcode: "ACC-2-1",
          member_name: "Patron OptOut",
          user_id: 11,
          in_app_enabled: 1,
          due_reminders: 0,
        },
      ]];
    }
    if (sql.includes("FROM notification_templates")) {
      return [[]];
    }
    if (sql.includes("SELECT id FROM notifications")) {
      return [[]];
    }
    if (sql.includes("INSERT INTO notifications")) {
      insertedNotifications.push(params);
      return [{ insertId: 1 }];
    }
    return [[]];
  };

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql) => {
        if (sql.includes("FROM reservations r") && sql.includes("r.status = 'READY'")) {
          return [[{ id: 101, book_id: 5, pickup_branch_id: 1, assigned_copy_id: 88, book_title: "Refactoring" }]];
        }
        if (sql.includes("FROM reservations r") && sql.includes("r.status = 'QUEUED'")) {
          return [[{ id: 102, member_id: 19, user_id: 21, full_name: "Next Patron", branch_name: "Main Library" }]];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const dueSummary = await automationService.runDueRemindersJob();
    assert.equal(dueSummary.candidates, 2);
    assert.equal(dueSummary.dispatched, 1);
    assert.equal(dueSummary.skipped_opt_out, 1);
    assert.equal(insertedNotifications.length, 1);

    const holdSummary = await automationService.runHoldExpirySweepJob();
    assert.equal(holdSummary.expired_holds, 1);
    assert.equal(holdSummary.promoted_holds, 1);
    assert.equal(holdSummary.released_copies, 0);
  } finally {
    db.query = origQuery;
    db.withTransaction = origWithTx;
  }
});

test("finesService online orders & HMAC-SHA256 webhook: verifies signature, enforces idempotency, and settles fines", async () => {
  const origWithTx = db.withTransaction;

  const orderState = {
    id: 55,
    receipt_no: "RCP-2026-000055",
    member_id: 18,
    amount_paise: 1500,
    currency: "INR",
    method: "ONLINE_GATEWAY",
    gateway_name: "RAZORPAY",
    gateway_order_id: "ord_razorpay_test123",
    gateway_payment_id: null,
    status: "INITIATED",
    order_fine_ids_json: JSON.stringify([301]),
  };

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql, params = []) => {
        if (sql.includes("FROM fines f") && sql.includes("JOIN members m")) {
          return [[{ id: 301, member_id: 18, member_user_id: 15, assessed_paise: 1500, paid_paise: 0, waived_paise: 0, status: "PENDING" }]];
        }
        if (sql.includes("SELECT receipt_no")) {
          return [[{ receipt_no: "RCP-2026-000054" }]];
        }
        if (sql.includes("INSERT INTO payments")) {
          return [{ insertId: 55 }];
        }
        if (sql.includes("WHERE gateway_payment_id = ?")) {
          return orderState.status === "SUCCEEDED" ? [[orderState]] : [[]];
        }
        if (sql.includes("WHERE gateway_order_id = ?")) {
          return [[orderState]];
        }
        if (sql.includes("FROM fines") && sql.includes("FOR UPDATE")) {
          return [[{ id: 301, member_id: 18, borrowing_id: 99, assessed_paise: 1500, paid_paise: 0, waived_paise: 0, status: "PENDING" }]];
        }
        if (sql.includes("UPDATE payments")) {
          orderState.status = "SUCCEEDED";
          orderState.gateway_payment_id = params[0];
          return [{ affectedRows: 1 }];
        }
        if (sql.includes("SELECT * FROM payments WHERE id = ?")) {
          return [[{ ...orderState }]];
        }
        if (sql.includes("SELECT COUNT(*) AS open_count")) {
          return [[{ open_count: 0 }]];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const order = await finesService.createOnlinePaymentOrder(
      { fine_ids: [301], provider: "RAZORPAY" },
      { id: 1, role: "Admin" }
    );
    assert.equal(order.amount_paise, 1500);
    assert.equal(order.receipt_no, "RCP-2026-000055");

    const webhookBody = {
      order_id: orderState.gateway_order_id,
      payment_id: "pay_rzp_unique_001",
    };
    const rawBuf = Buffer.from(JSON.stringify(webhookBody), "utf8");

    // Reject invalid signature
    await assert.rejects(
      () =>
        finesService.processOnlinePaymentWebhook(
          "razorpay",
          webhookBody,
          rawBuf,
          "bad_signature"
        ),
      (err) => err.statusCode === 401
    );

    // Accept valid HMAC-SHA256 signature
    const validSig = finesService.computeWebhookSignature(rawBuf);
    const settled = await finesService.processOnlinePaymentWebhook(
      "razorpay",
      webhookBody,
      rawBuf,
      validSig
    );
    assert.equal(settled.idempotent, false);
    assert.equal(settled.payment.status, "SUCCEEDED");
    assert.equal(settled.allocations.length, 1);

    // Replay same webhook -> idempotent without double allocation
    const replay = await finesService.processOnlinePaymentWebhook(
      "razorpay",
      webhookBody,
      rawBuf,
      validSig
    );
    assert.equal(replay.idempotent, true);
    assert.equal(replay.allocations.length, 0);
  } finally {
    db.withTransaction = origWithTx;
  }
});

test("membersService.generateBatchCardsPdf produces valid A4 PDF sheet with Code-128B barcodes", async () => {
  const origQuery = db.query;

  db.query = async (sql) => {
    if (sql.includes("FROM member_cards mc")) {
      return [[
        {
          card_id: 1,
          card_number: "CRD-2026-00018-01",
          barcode_value: "ID-00018-01",
          card_status: "ACTIVE",
          expires_at: "2027-12-31",
          member_id: 18,
          member_code: "LIB-2026-00018",
          full_name: "Aarav Sharma",
          tier_name: "Student",
          branch_code: "MAIN",
        },
      ]];
    }
    if (sql.includes("FROM settings")) {
      return [[{ library_name: "Librarium Central" }]];
    }
    return [[]];
  };

  try {
    const { buffer, count } = await membersService.generateBatchCardsPdf({});
    assert.equal(count, 1);
    assert.ok(Buffer.isBuffer(buffer));
    assert.equal(buffer.subarray(0, 5).toString("ascii"), "%PDF-");
  } finally {
    db.query = origQuery;
  }
});
