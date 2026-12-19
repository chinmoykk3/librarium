const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test_jwt_secret_for_librarium_phase3";
process.env.DIGITAL_SIGNING_SECRET =
  process.env.DIGITAL_SIGNING_SECRET || "test_digital_hmac_secret_phase3";

const db = require("../src/config/db");
const acquisitionsService = require("../src/modules/acquisitions/acquisitions.service");
const spacesService = require("../src/modules/spaces/spaces.service");
const digitalService = require("../src/modules/digital/digital.service");

test("Phase 3 SQL migration & seed files define all 15 tables and seed baseline data", () => {
  const migSql = fs.readFileSync(
    path.join(__dirname, "../src/db/migrations/008_phase3_acquisitions_spaces_digital.sql"),
    "utf8"
  );
  const seedSql = fs.readFileSync(
    path.join(__dirname, "../src/db/migrations/009_seed_phase3.sql"),
    "utf8"
  );

  const expectedTables = [
    "vendors",
    "budgets",
    "purchase_orders",
    "purchase_order_items",
    "serial_subscriptions",
    "serial_issues",
    "study_spaces",
    "space_bookings",
    "equipment_items",
    "equipment_loans",
    "digital_assets",
    "reading_lists",
    "reading_list_items",
    "library_events",
    "event_registrations",
  ];

  for (const tbl of expectedTables) {
    assert.match(
      migSql,
      new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}`, "i"),
      `Missing table definition for ${tbl}`
    );
  }

  assert.match(seedSql, /National Academic Book House/i);
  assert.match(seedSql, /FUND-CS-2026/i);
  assert.match(seedSql, /POD-A1/i);
  assert.match(seedSql, /EQ-LAP-001/i);
  assert.match(seedSql, /Communications of the ACM/i);
});

test("acquisitionsService: createPurchaseOrder encumbers budget and rejects budget overrun", async () => {
  const origWithTx = db.withTransaction;
  const queries = [];

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql, params = []) => {
        queries.push({ sql, params });
        if (sql.includes("FROM vendors WHERE id = ?")) {
          return [[{ id: 1 }]];
        }
        if (sql.includes("FROM budgets WHERE id = ? FOR UPDATE")) {
          return [[{
            id: 2,
            allocated_paise: 100000,
            encumbered_paise: 20000,
            spent_paise: 30000,
          }]];
        }
        if (sql.includes("INSERT INTO purchase_orders")) {
          return [{ insertId: 15 }];
        }
        if (sql.includes("SELECT * FROM purchase_orders WHERE id = ?")) {
          return [[{
            id: 15,
            po_number: "PO-2026-123456",
            vendor_id: 1,
            budget_id: 2,
            branch_id: 1,
            status: "DRAFT",
            total_paise: 40000,
          }]];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const created = await acquisitionsService.createPurchaseOrder(
      {
        vendor_id: 1,
        budget_id: 2,
        branch_id: 1,
        items: [{ book_id: 5, quantity_ordered: 2, unit_cost_paise: 20000 }],
      },
      { userId: 1, role: "Admin" }
    );
    assert.equal(created.total_paise, 40000);
    assert.equal(created.items.length, 1);
    assert.ok(
      queries.some(
        (q) =>
          q.sql.includes("UPDATE budgets SET encumbered_paise = encumbered_paise + ?") &&
          q.params[0] === 40000
      )
    );

    await assert.rejects(
      () =>
        acquisitionsService.createPurchaseOrder(
          {
            vendor_id: 1,
            budget_id: 2,
            items: [{ book_id: 5, quantity_ordered: 3, unit_cost_paise: 20000 }],
          },
          { userId: 1, role: "Admin" }
        ),
      (err) => err.statusCode === 409 && err.code === "BUDGET_EXCEEDED"
    );
  } finally {
    db.withTransaction = origWithTx;
  }
});

test("acquisitionsService: receivePurchaseOrder creates barcoded book_copies, syncs books, and moves encumbered -> spent", async () => {
  const origWithTx = db.withTransaction;
  const queries = [];

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql, params = []) => {
        queries.push({ sql, params });
        if (sql.includes("FROM purchase_orders WHERE id = ? FOR UPDATE")) {
          return [[{
            id: 15,
            po_number: "PO-2026-123456",
            budget_id: 2,
            branch_id: 1,
            status: "APPROVED",
          }]];
        }
        if (sql.includes("FROM purchase_order_items WHERE po_id = ? FOR UPDATE")) {
          return [[{
            id: 91,
            po_id: 15,
            book_id: 5,
            acquisition_request_id: 8,
            quantity_ordered: 2,
            quantity_received: 0,
            unit_cost_paise: 15000,
          }]];
        }
        if (sql.includes("SELECT COUNT(*) AS cnt FROM book_copies")) {
          return [[{ cnt: 3 }]];
        }
        if (sql.includes("SELECT id FROM book_copies WHERE barcode = ?")) {
          return [[]];
        }
        if (sql.includes("SELECT quantity_ordered, quantity_received FROM purchase_order_items")) {
          return [[{ quantity_ordered: 2, quantity_received: 2 }]];
        }
        if (sql.includes("SELECT * FROM purchase_orders WHERE id = ?")) {
          return [[{ id: 15, po_number: "PO-2026-123456", status: "RECEIVED" }]];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const result = await acquisitionsService.receivePurchaseOrder(
      15,
      {},
      { userId: 1, role: "Admin" }
    );
    assert.equal(result.purchase_order.status, "RECEIVED");
    assert.equal(result.copies_created.length, 2);
    assert.equal(result.copies_created[0].barcode, "ACC-5-4");
    assert.equal(result.copies_created[1].barcode, "ACC-5-5");
    assert.equal(result.received_paise, 30000);
    assert.ok(queries.some((q) => q.sql.includes("UPDATE books")));
    assert.ok(
      queries.some(
        (q) =>
          q.sql.includes("encumbered_paise = GREATEST(encumbered_paise - ?, 0)") &&
          q.sql.includes("spent_paise = spent_paise + ?") &&
          q.params[0] === 30000
      )
    );
    assert.ok(
      queries.some((q) => q.sql.includes("UPDATE acquisition_requests SET status = 'RECEIVED'"))
    );
  } finally {
    db.withTransaction = origWithTx;
  }
});

test("spacesService: createBooking rejects overlapping time slots (409) and books free slots", async () => {
  const origWithTx = db.withTransaction;
  let hasConflict = false;

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql) => {
        if (sql.includes("FROM study_spaces WHERE id = ? FOR UPDATE")) {
          return [[{ id: 1, is_active: 1 }]];
        }
        if (sql.includes("FROM space_bookings") && sql.includes("FOR UPDATE")) {
          return [hasConflict ? [{ id: 88 }] : []];
        }
        if (sql.includes("INSERT INTO space_bookings")) {
          return [{ insertId: 42 }];
        }
        if (sql.includes("SELECT * FROM space_bookings WHERE id = ?")) {
          return [[{
            id: 42,
            space_id: 1,
            member_id: 3,
            booking_date: "2026-12-22",
            start_time: "10:00",
            end_time: "12:00",
            status: "CONFIRMED",
          }]];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const created = await spacesService.createBooking(
      {
        space_id: 1,
        member_id: 3,
        booking_date: "2026-12-22",
        start_time: "10:00",
        end_time: "12:00",
      },
      { userId: 1, role: "Admin" }
    );
    assert.equal(created.status, "CONFIRMED");

    hasConflict = true;
    await assert.rejects(
      () =>
        spacesService.createBooking(
          {
            space_id: 1,
            member_id: 4,
            booking_date: "2026-12-22",
            start_time: "11:00",
            end_time: "13:00",
          },
          { userId: 1, role: "Admin" }
        ),
      (err) => err.statusCode === 409 && err.code === "SLOT_CONFLICT"
    );
  } finally {
    db.withTransaction = origWithTx;
  }
});

test("spacesService: issueEquipment & returnEquipment toggle equipment status atomically", async () => {
  const origWithTx = db.withTransaction;
  const queries = [];

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql, params = []) => {
        queries.push({ sql, params });
        if (sql.includes("FROM equipment_items WHERE id = ? FOR UPDATE")) {
          return [[{ id: 1, asset_tag: "EQ-LAP-001", status: "AVAILABLE" }]];
        }
        if (sql.includes("INSERT INTO equipment_loans")) {
          return [{ insertId: 77 }];
        }
        if (sql.includes("FROM equipment_loans WHERE id = ? FOR UPDATE")) {
          return [[{ id: 77, equipment_id: 1, member_id: 2, status: "ISSUED" }]];
        }
        if (sql.includes("SELECT * FROM equipment_loans WHERE id = ?")) {
          const isReturned = queries.some((q) =>
            q.sql.includes("UPDATE equipment_loans SET status = 'RETURNED'")
          );
          return [[{ id: 77, equipment_id: 1, status: isReturned ? "RETURNED" : "ISSUED" }]];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const loan = await spacesService.issueEquipment(
      1,
      { member_id: 2, hours: 12 },
      { userId: 1, role: "Admin" }
    );
    assert.equal(loan.status, "ISSUED");
    assert.ok(queries.some((q) => q.sql.includes("UPDATE equipment_items SET status = 'ISSUED'")));

    const returned = await spacesService.returnEquipment(77, { userId: 1, role: "Admin" });
    assert.equal(returned.status, "RETURNED");
    assert.ok(queries.some((q) => q.sql.includes("UPDATE equipment_items SET status = 'AVAILABLE'")));
  } finally {
    db.withTransaction = origWithTx;
  }
});

test("digitalService: HMAC signed URLs verify cleanly, reject tampering & expiry, and events enforce waitlist", async () => {
  const origQuery = db.query;
  const origWithTx = db.withTransaction;

  db.query = async (sql, params = []) => {
    if (sql.includes("FROM digital_assets WHERE id = ?")) {
      return [[{
        id: 5,
        book_id: 2,
        title: "Course Notes PDF",
        format: "PDF",
        storage_key: null,
        external_url: "https://example.edu/notes.pdf",
        is_active: 1,
      }]];
    }
    if (sql.includes("FROM digital_assets da")) {
      return [[{
        id: 5,
        book_id: 2,
        book_title: "Clean Architecture",
        title: "Course Notes PDF",
        format: "PDF",
        storage_key: null,
        external_url: "https://example.edu/notes.pdf",
        is_active: 1,
      }]];
    }
    return [[]];
  };

  let registeredCount = 1;
  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql, params = []) => {
        if (sql.includes("FROM library_events WHERE id = ? FOR UPDATE")) {
          return [[{ id: 3, capacity: 2, status: "SCHEDULED" }]];
        }
        if (sql.includes("SELECT COUNT(*) AS cnt")) {
          return [[{ cnt: registeredCount }]];
        }
        if (sql.includes("SELECT * FROM event_registrations WHERE event_id = ? AND member_id = ?")) {
          const status = registeredCount < 2 ? "REGISTERED" : "WAITLISTED";
          return [[{ id: 10, event_id: 3, member_id: params[1], status }]];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const signed = await digitalService.generateSignedAssetUrl(5, 9, 120);
    assert.ok(signed.token.includes("."));
    assert.ok(signed.signed_url.startsWith("/api/v1/digital/access/"));

    const resolved = await digitalService.resolveSignedAssetAccess(signed.token);
    assert.equal(resolved.asset.id, 5);
    assert.equal(resolved.granted_to_user_id, 9);

    assert.throws(
      () => digitalService.verifyAssetToken(`${signed.token}tamper`),
      (err) => err.statusCode === 401 && err.code === "INVALID_SIGNED_URL"
    );

    const expiredToken = digitalService.signAssetToken({
      asset_id: 5,
      book_id: 2,
      user_id: 9,
      exp: Date.now() - 5000,
    });
    assert.throws(
      () => digitalService.verifyAssetToken(expiredToken),
      (err) => err.statusCode === 401 && err.code === "SIGNED_URL_EXPIRED"
    );

    const rsvp1 = await digitalService.rsvpEvent(3, { member_id: 11 });
    assert.equal(rsvp1.status, "REGISTERED");

    registeredCount = 2;
    const rsvp2 = await digitalService.rsvpEvent(3, { member_id: 12 });
    assert.equal(rsvp2.status, "WAITLISTED");
  } finally {
    db.query = origQuery;
    db.withTransaction = origWithTx;
  }
});
