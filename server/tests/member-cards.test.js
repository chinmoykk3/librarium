const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test_jwt_secret_for_librarium_member_cards";

const db = require("../src/config/db");
const { CODE128_PATTERNS, encodeCode128B } = require("../src/utils/code128");
const membersService = require("../src/modules/members/members.service");
const circulationService = require("../src/modules/circulation/circulation.service");

test("code128: every pattern has valid ISO/IEC 15417 module sum and encodes barcodes", () => {
  for (let i = 0; i < 106; i += 1) {
    const sum = [...CODE128_PATTERNS[i]].reduce((acc, ch) => acc + Number(ch), 0);
    assert.equal(sum, 11, `Symbol ${i} should sum to 11 modules`);
  }
  const stopSum = [...CODE128_PATTERNS[106]].reduce((acc, ch) => acc + Number(ch), 0);
  assert.equal(stopSum, 13, "Stop symbol 106 should sum to 13 modules");

  const encoded = encodeCode128B("ID-00018-01");
  assert.equal(encoded.text, "ID-00018-01");
  assert.equal(encoded.values[0], 104); // Start B
  assert.equal(encoded.values[encoded.values.length - 1], 106); // Stop
  // 1 start + 11 chars + 1 checksum = 13 * 11 + 13 stop = 156 modules
  assert.equal(encoded.totalModules, 13 * 11 + 13);
  assert.ok(encoded.bars.length > 20);

  assert.throws(() => encodeCode128B("   "), /cannot be empty/i);
});

test("005_member_cards.sql migration defines member_cards table and constraints", () => {
  const sqlPath = path.join(
    __dirname,
    "../src/db/migrations/005_member_cards.sql"
  );
  assert.equal(fs.existsSync(sqlPath), true);
  const sql = fs.readFileSync(sqlPath, "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS member_cards/i);
  assert.match(sql, /uq_member_cards_number/i);
  assert.match(sql, /uq_member_cards_barcode/i);
});

test("issueMemberCard revokes prior ACTIVE card, issues new barcode, and optionally bills reissue fee", async () => {
  const origWithTx = db.withTransaction;
  const queries = [];

  const mockMember = {
    id: 18,
    public_id: "01TESTMEMBER00000000000018",
    member_code: "LIB-2026-00018",
    full_name: "Aarav Sharma",
    email: "aarav@librarium.edu",
    status: "ACTIVE",
    tier_name: "Student",
    branch_name: "Main Library",
    expiry_date: "2027-06-30",
    deleted_at: null,
  };

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql, params = []) => {
        queries.push({ sql, params });
        if (sql.includes("FROM members m") && sql.includes("WHERE")) {
          return [[mockMember]];
        }
        if (sql.includes("FROM member_cards") && sql.includes("FOR UPDATE")) {
          return [[{ id: 1, card_number: "CRD-2026-00018-01", status: "ACTIVE", reissue_number: 1 }]];
        }
        if (sql.includes("SELECT id FROM member_cards WHERE card_number")) {
          return [[]];
        }
        if (sql.includes("INSERT INTO member_cards")) {
          return [{ insertId: 2 }];
        }
        if (sql.includes("SELECT * FROM member_cards WHERE id = ?")) {
          return [[{
            id: 2,
            member_id: 18,
            card_number: `CRD-${new Date().getUTCFullYear()}-00018-02`,
            barcode_value: "ID-00018-02",
            status: "ACTIVE",
            issue_reason: "LOST_REPLACEMENT",
            reissue_number: 2,
          }]];
        }
        if (sql.includes("INSERT INTO fines") || sql.includes("INSERT INTO audit_logs") || sql.includes("UPDATE member_cards")) {
          return [{ affectedRows: 1 }];
        }
        return [[]];
      },
    };
    return fn(conn);
  };

  try {
    const res = await membersService.issueMemberCard(
      18,
      { issue_reason: "LOST_REPLACEMENT", reissue_fee_paise: 5000 },
      { userId: 1, role: "Admin" }
    );

    assert.equal(res.card.barcode_value, "ID-00018-02");
    assert.equal(res.card.reissue_number, 2);
    assert.equal(res.reissue_fee_paise, 5000);
    assert.ok(queries.some((q) => q.sql.includes("UPDATE member_cards") && q.params[0] === "LOST"));
    assert.ok(queries.some((q) => q.sql.includes("INSERT INTO fines") && q.params[1] === 5000));
    assert.ok(queries.some((q) => q.sql.includes("INSERT INTO audit_logs")));
  } finally {
    db.withTransaction = origWithTx;
  }
});

test("scanMemberCard detects REVOKED/LOST cards and computes warnings & can_borrow", async () => {
  const origQuery = db.query;

  db.query = async (sql) => {
    if (sql.includes("FROM member_cards") && sql.includes("WHERE barcode_value")) {
      return [[{
        id: 1,
        member_id: 18,
        card_number: "CRD-2026-00018-01",
        barcode_value: "ID-00018-01",
        status: "LOST",
        revoke_reason: "Reported lost at desk",
      }]];
    }
    if (sql.includes("FROM members m")) {
      return [[{
        id: 18,
        public_id: "01TESTMEMBER00000000000018",
        member_code: "LIB-2026-00018",
        full_name: "Aarav Sharma",
        email: "aarav@librarium.edu",
        status: "ACTIVE",
        max_active_loans: 3,
        max_reservations: 3,
        loan_days: 14,
        deleted_at: null,
      }]];
    }
    if (sql.includes("AS active_loans")) {
      return [[{ active_loans: 1 }]];
    }
    if (sql.includes("AS unpaid_fines_count")) {
      return [[{ unpaid_fines_count: 1, unpaid_paise: 5000 }]];
    }
    if (sql.includes("AS legacy_unpaid_count")) {
      return [[{ legacy_unpaid_count: 0, legacy_unpaid_paise: 0 }]];
    }
    if (sql.includes("FROM borrowings b")) {
      return [[{
        id: 99,
        book_id: 4,
        title: "Clean Architecture",
        copy_barcode: "ACC-4-1",
        due_date: "2026-12-25",
        status: "Issued",
        overdue_days: 0,
      }]];
    }
    return [[]];
  };

  try {
    const result = await membersService.scanMemberCard("ID-00018-01");
    assert.equal(result.match_type, "card");
    assert.equal(result.can_borrow, false);
    assert.ok(result.warnings.some((w) => w.code === "CARD_NOT_ACTIVE"));
    assert.ok(result.warnings.some((w) => w.code === "UNPAID_FINES"));
    assert.equal(result.active_borrowings.length, 1);
  } finally {
    db.query = origQuery;
  }
});

test("generateMemberCardPdf produces a valid PDF buffer using Code-128B bars", async () => {
  const origQuery = db.query;

  db.query = async (sql) => {
    if (sql.includes("FROM members m")) {
      return [[{
        id: 18,
        public_id: "01TESTMEMBER00000000000018",
        member_code: "LIB-2026-00018",
        full_name: "Aarav Sharma",
        email: "aarav@librarium.edu",
        status: "ACTIVE",
        tier_name: "Student",
        branch_name: "Main Library",
        join_date: "2026-01-10",
        expiry_date: "2027-01-10",
      }]];
    }
    if (sql.includes("FROM settings")) {
      return [[{ library_name: "Librarium Central" }]];
    }
    if (sql.includes("FROM member_cards")) {
      return [[{
        id: 2,
        card_number: "CRD-2026-00018-02",
        barcode_value: "ID-00018-02",
        status: "ACTIVE",
        issued_at: "2026-12-19",
        expires_at: "2027-12-19",
      }]];
    }
    return [[]];
  };

  try {
    const { buffer, filename } = await membersService.generateMemberCardPdf(18);
    assert.equal(filename, "library-card-CRD-2026-00018-02.pdf");
    assert.ok(Buffer.isBuffer(buffer));
    assert.equal(buffer.subarray(0, 5).toString("ascii"), "%PDF-");
    assert.ok(buffer.length > 1000);
  } finally {
    db.query = origQuery;
  }
});

test("circulation.issueBook rejects revoked ID card_barcode with 409 CARD_NOT_ACTIVE", async () => {
  const origWithTx = db.withTransaction;

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql) => {
        if (sql.includes("FROM member_cards")) {
          return [[{
            id: 1,
            member_id: 18,
            card_number: "CRD-2026-00018-01",
            status: "LOST",
            expires_at: "2027-12-31",
          }]];
        }
        return [[]];
      },
    };
    return fn(conn);
  };

  try {
    await assert.rejects(
      () =>
        circulationService.issueBook(
          { card_barcode: "ID-00018-01", copy_barcode: "ACC-1-1" },
          { id: 1, role: "Admin" }
        ),
      (err) => err.statusCode === 409 && err.code === "CARD_NOT_ACTIVE"
    );
  } finally {
    db.withTransaction = origWithTx;
  }
});
