const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test_jwt_secret_for_librarium_phase4";
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;

const db = require("../src/config/db");
const totp = require("../src/utils/totp");
const authService = require("../src/modules/auth/auth.service");
const metrics = require("../src/middleware/metrics");
const ecosystemService = require("../src/modules/ecosystem/ecosystem.service");
const createApp = require("../src/app");

test("Phase 4 SQL migration & seed files define all 6 tables and idempotent seeds", () => {
  const migSql = fs.readFileSync(
    path.join(__dirname, "../src/db/migrations/010_phase4_ecosystem_compliance.sql"),
    "utf8"
  );
  const seedSql = fs.readFileSync(
    path.join(__dirname, "../src/db/migrations/011_seed_phase4.sql"),
    "utf8"
  );

  const expectedTables = [
    "user_mfa_secrets",
    "sso_providers",
    "outbound_webhooks",
    "webhook_deliveries",
    "compliance_requests",
    "ai_search_logs",
  ];

  for (const tbl of expectedTables) {
    assert.match(
      migSql,
      new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}`, "i"),
      `Missing table definition for ${tbl}`
    );
  }

  assert.match(seedSql, /CAMPUS-OIDC/i);
  assert.match(seedSql, /ON DUPLICATE KEY UPDATE/i);
  assert.match(seedSql, /SIEM Audit Forwarder/i);
  assert.match(seedSql, /WHERE NOT EXISTS/i);
});

test("utils/totp: generates Base32 secrets, RFC 6238 tokens, verifies drift window, and builds otpauth URI", () => {
  const secret = totp.generateBase32Secret(20);
  assert.match(secret, /^[A-Z2-7]{32}$/);

  // RFC 6238 known SHA1 test vector: ASCII "12345678901234567890" -> Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
  const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  const token59s = totp.generateTotpToken(rfcSecret, {
    timestamp: 59 * 1000,
    digits: 8,
    stepSeconds: 30,
  });
  assert.equal(token59s, "94287082");

  const nowMs = 1_766_200_000_000;
  const currentCode = totp.generateTotpToken(secret, { timestamp: nowMs });
  const prevStepCode = totp.generateTotpToken(secret, {
    timestamp: nowMs - 30_000,
  });
  const staleCode = totp.generateTotpToken(secret, {
    timestamp: nowMs - 120_000,
  });

  assert.match(currentCode, /^\d{6}$/);
  assert.equal(
    totp.verifyTotpToken(secret, currentCode, { timestamp: nowMs }),
    true
  );
  assert.equal(
    totp.verifyTotpToken(secret, prevStepCode, { timestamp: nowMs, window: 1 }),
    true
  );
  assert.equal(
    totp.verifyTotpToken(secret, staleCode, { timestamp: nowMs, window: 1 }),
    false
  );
  assert.equal(
    totp.verifyTotpToken(secret, "abcdef", { timestamp: nowMs }),
    false
  );

  const uri = totp.buildOtpAuthUri({
    secret,
    accountName: "librarian@campus.edu",
    issuer: "Librarium",
  });
  assert.ok(uri.startsWith("otpauth://totp/Librarium:librarian%40campus.edu?"));
  assert.ok(uri.includes(`secret=${secret}`));
  assert.ok(uri.includes("issuer=Librarium"));
});

test("authService MFA: setup, verify, login MFA_REQUIRED/INVALID_MFA_CODE challenge, and verified login", async () => {
  const origQuery = db.query;
  const passwordHash = await bcrypt.hash("StrongPass#2026", 4);
  const userRecord = {
    id: 42,
    public_id: "01JPHASE4USER0000000000042",
    full_name: "Ada Librarian",
    email: "ada.mfa@librarium.local",
    password: passwordHash,
    role: "LIBRARIAN",
    status: "ACTIVE",
    failed_logins: 0,
    locked_until: null,
  };
  let mfaRow = null;

  db.query = async (sql, params = []) => {
    if (sql.includes("SELECT id, email, full_name FROM users WHERE id = ?")) {
      return [[{ id: userRecord.id, email: userRecord.email, full_name: userRecord.full_name }]];
    }
    if (sql.includes("INSERT INTO user_mfa_secrets")) {
      mfaRow = {
        user_id: params[0],
        secret_base32: params[1],
        is_enabled: 0,
        backup_codes_json: params[2],
        verified_at: null,
      };
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("SELECT * FROM user_mfa_secrets WHERE user_id = ?")) {
      return [mfaRow ? [mfaRow] : []];
    }
    if (sql.includes("UPDATE user_mfa_secrets SET is_enabled = 1")) {
      mfaRow.is_enabled = 1;
      mfaRow.verified_at = new Date();
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("SELECT verified_at FROM user_mfa_secrets WHERE user_id = ?")) {
      return [[{ verified_at: mfaRow.verified_at }]];
    }
    if (sql.includes("SELECT * FROM users WHERE email = ?")) {
      return [[userRecord]];
    }
    if (sql.includes("INSERT INTO refresh_tokens")) {
      return [{ insertId: 101 }];
    }
    if (sql.includes("UPDATE users SET failed_logins = 0")) {
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("INSERT INTO audit_logs")) {
      return [{ insertId: 1 }];
    }
    return [[]];
  };

  try {
    const setup = await authService.setupMfa({
      userId: userRecord.id,
      userRole: userRecord.role,
    });
    assert.ok(setup.secret);
    assert.ok(setup.otpauth_uri.startsWith("otpauth://totp/"));
    assert.equal(setup.backup_codes.length, 8);

    const liveCode = totp.generateTotpToken(setup.secret);
    const verified = await authService.verifyMfa({
      userId: userRecord.id,
      userRole: userRecord.role,
      code: liveCode,
    });
    assert.equal(verified.enabled, true);
    assert.ok(verified.verified_at);

    await assert.rejects(
      () =>
        authService.login({
          email: userRecord.email,
          password: "StrongPass#2026",
        }),
      (err) => err.statusCode === 401 && err.code === "MFA_REQUIRED"
    );

    await assert.rejects(
      () =>
        authService.login({
          email: userRecord.email,
          password: "StrongPass#2026",
          totp_code: "000000",
        }),
      (err) => err.statusCode === 401 && err.code === "INVALID_MFA_CODE"
    );

    const loginOk = await authService.login({
      email: userRecord.email,
      password: "StrongPass#2026",
      totp_code: totp.generateTotpToken(setup.secret),
    });
    assert.ok(loginOk.accessToken);
    assert.equal(loginOk.user.email, userRecord.email);
  } finally {
    db.query = origQuery;
  }
});

test("authService OIDC SSO: authorize builds state & URL, callback auto-provisions safe role without Admin escalation", async () => {
  const origQuery = db.query;
  const providerRow = {
    id: 7,
    code: "CAMPUS-OIDC",
    name: "Campus OIDC SSO",
    issuer_url: "https://sso.campus.edu",
    client_id: "librarium-client",
    authorization_endpoint: "https://sso.campus.edu/oauth2/authorize",
    token_endpoint: "https://sso.campus.edu/oauth2/token",
    jwks_uri: "https://sso.campus.edu/.well-known/jwks.json",
    auto_provision_role: "Admin", // Should be safely clamped to Student, never Admin
    is_active: 1,
    created_at: new Date(),
  };

  let insertedUser = null;

  db.query = async (sql, params = []) => {
    if (sql.includes("FROM sso_providers") && sql.includes("UPPER(code) = UPPER(?)")) {
      return [
        String(params[0]).toUpperCase() === "CAMPUS-OIDC" ? [providerRow] : [],
      ];
    }
    if (sql.includes("SELECT * FROM users WHERE email = ?")) {
      return [[]];
    }
    if (sql.includes("INSERT INTO users")) {
      insertedUser = {
        id: 88,
        public_id: params[0],
        full_name: params[1],
        email: params[2],
        role: params[4],
      };
      return [{ insertId: 88 }];
    }
    if (sql.includes("SELECT id FROM roles WHERE code = ?")) {
      return [[{ id: 5 }]];
    }
    if (sql.includes("FROM members WHERE user_id = ?")) {
      return [[]];
    }
    if (sql.includes("FROM membership_tiers")) {
      return [[{ id: 1 }]];
    }
    if (sql.includes("INSERT INTO members")) {
      return [{ insertId: 55 }];
    }
    if (sql.includes("INSERT INTO refresh_tokens")) {
      return [{ insertId: 202 }];
    }
    return [{ affectedRows: 1 }];
  };

  try {
    const authInit = await authService.getSsoAuthorizeUrl({
      code: "campus-oidc",
      redirectUri: "https://library.campus.edu/sso/callback",
    });
    assert.ok(authInit.state.includes("."));
    const parsedUrl = new URL(authInit.authorize_url);
    assert.equal(parsedUrl.searchParams.get("client_id"), "librarium-client");
    assert.equal(parsedUrl.searchParams.get("state"), authInit.state);
    assert.equal(
      parsedUrl.searchParams.get("redirect_uri"),
      "https://library.campus.edu/sso/callback"
    );

    const callbackResult = await authService.ssoCallback({
      code: "CAMPUS-OIDC",
      state: authInit.state,
      id_token_claims: {
        email: "sso.student@campus.edu",
        name: "SSO Patron",
        sub: "oidc-sub-999",
        iss: "https://sso.campus.edu",
        aud: "librarium-client",
      },
    });

    assert.equal(callbackResult.auto_provisioned, true);
    assert.equal(callbackResult.user.role, "Student");
    assert.equal(insertedUser.role, "Student");
    assert.ok(callbackResult.accessToken);
    assert.ok(callbackResult.refreshToken);

    await assert.rejects(
      () =>
        authService.ssoCallback({
          code: "CAMPUS-OIDC",
          id_token_claims: {
            email: "sso.student@campus.edu",
            iss: "https://evil-issuer.example",
            aud: "librarium-client",
          },
        }),
      (err) => err.statusCode === 401 && err.code === "INVALID_SSO_CLAIMS"
    );
  } finally {
    db.query = origQuery;
  }
});

test("middleware/metrics: records request counters, error counts, latency buckets, and formats Prometheus 0.0.4 text", () => {
  metrics.resetMetrics();

  try {
    const runReq = ({ method, originalUrl, statusCode }) => {
      const listeners = {};
      const req = { method, originalUrl };
      const res = {
        statusCode,
        on(ev, cb) {
          listeners[ev] = cb;
        },
      };
      let nextCalled = false;
      metrics.metricsMiddleware(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      listeners.finish();
    };

    runReq({ method: "GET", originalUrl: "/api/v1/books?page=1", statusCode: 200 });
    runReq({ method: "POST", originalUrl: "/api/v1/ecosystem/sip2/message", statusCode: 500 });

    const snap = metrics.getMetricsSnapshot();
    assert.equal(snap.totalRequests, 2);
    assert.equal(snap.errorRequests, 1);
    assert.ok(snap.avgDurationMs >= 0);
    assert.ok(snap.p95ApproxMs >= 0);
    assert.equal(snap.routes.length, 2);

    const prom = metrics.formatPrometheusMetrics();
    assert.match(prom, /# TYPE librarium_http_requests_total counter/);
    assert.match(
      prom,
      /librarium_http_requests_total\{method="GET",route_group="\/api\/v1\/books",status_class="2xx"\} 1/
    );
    assert.match(prom, /librarium_http_errors_total 1/);
    assert.match(prom, /librarium_http_request_duration_ms_bucket\{le="\+Inf"\} 2/);
  } finally {
    metrics.resetMetrics();
  }
});

test("ecosystemService: outbound webhook HMAC-SHA256 signing & testWebhook delivery", async () => {
  const origQuery = db.query;
  const origFetch = globalThis.fetch;
  let capturedFetch = null;

  globalThis.fetch = async (url, init) => {
    capturedFetch = { url, init };
    return new Response("accepted", { status: 202 });
  };

  db.query = async (sql, params = []) => {
    if (sql.includes("FROM outbound_webhooks WHERE id = ?")) {
      return [[{
        id: 14,
        name: "SIEM Forwarder",
        target_url: "https://hooks.campus.edu/librarium",
        secret_key: "super_secret_hmac_key",
        events_json: JSON.stringify(["CIRCULATION_ISSUE"]),
        is_active: 1,
      }]];
    }
    if (sql.includes("INSERT INTO webhook_deliveries")) {
      return [{ insertId: 501 }];
    }
    if (sql.includes("FROM webhook_deliveries WHERE id = ?")) {
      return [[{
        id: 501,
        webhook_id: 14,
        event_name: "webhook.test",
        status: "DELIVERED",
        http_status: 202,
        response_body: "accepted",
      }]];
    }
    return [[]];
  };

  try {
    const delivery = await ecosystemService.testWebhook(14);
    assert.equal(delivery.status, "DELIVERED");
    assert.equal(delivery.http_status, 202);
    assert.equal(capturedFetch.url, "https://hooks.campus.edu/librarium");
    assert.equal(capturedFetch.init.headers["X-Librarium-Event"], "webhook.test");

    const expectedSig = `sha256=${crypto
      .createHmac("sha256", "super_secret_hmac_key")
      .update(capturedFetch.init.body)
      .digest("hex")}`;
    assert.equal(capturedFetch.init.headers["X-Librarium-Signature"], expectedSig);
    assert.equal(
      ecosystemService.computeWebhookSignature("super_secret_hmac_key", capturedFetch.init.body),
      expectedSig
    );
  } finally {
    db.query = origQuery;
    globalThis.fetch = origFetch;
  }
});

test("ecosystemService: MARC21 JSON and Dublin Core XML export & standards import with deduplication", async () => {
  const origQuery = db.query;
  const insertedBooks = [];

  db.query = async (sql, params = []) => {
    if (sql.includes("SELECT id, title, author, category, isbn, isbn_13, published_year")) {
      return [[{
        id: 1,
        title: "Clean Code & Systems",
        author: "Robert Martin",
        category: "Engineering",
        isbn: "0132350882",
        isbn_13: "9780132350884",
        published_year: 2008,
      }]];
    }
    if (sql.includes("SELECT id, title, isbn, isbn_10, isbn_13 FROM books")) {
      return [[{
        id: 1,
        title: "Clean Code & Systems",
        isbn: "0132350882",
        isbn_10: "0132350882",
        isbn_13: "9780132350884",
      }]];
    }
    if (sql.includes("INSERT INTO books")) {
      insertedBooks.push({ title: params[1], author: params[2], isbn: params[4] });
      return [{ insertId: 90 + insertedBooks.length }];
    }
    if (sql.includes("INSERT INTO audit_logs")) {
      return [{ insertId: 1 }];
    }
    return [[]];
  };

  try {
    const dcXml = await ecosystemService.exportDublinCoreXml();
    assert.match(dcXml, /<oai_dc:dcCollection/);
    assert.match(dcXml, /<dc:title>Clean Code &amp; Systems<\/dc:title>/);
    assert.match(dcXml, /<dc:identifier>9780132350884<\/dc:identifier>/);

    const marcRecords = await ecosystemService.exportMarc21Json();
    assert.equal(marcRecords.length, 1);
    assert.equal(marcRecords[0].leader, "00000nam a2200000 i 4500");
    assert.ok(marcRecords[0].fields.some((f) => f["245"]?.subfields?.[0]?.a === "Clean Code & Systems"));

    const marcImport = await ecosystemService.importCatalogStandards({
      format: "MARC21_JSON",
      payload: [
        ...marcRecords, // duplicate should be skipped
        {
          leader: "00000nam a2200000 i 4500",
          fields: [
            { "020": { subfields: [{ a: "9780134685991" }] } },
            { 100: { subfields: [{ a: "Joshua Bloch" }] } },
            { 245: { subfields: [{ a: "Effective Java" }] } },
            { 260: { subfields: [{ c: "2018" }] } },
            { 650: { subfields: [{ a: "Java" }] } },
          ],
        },
      ],
    });
    assert.equal(marcImport.imported, 1);
    assert.equal(marcImport.skipped, 1);
    assert.equal(insertedBooks[0].title, "Effective Java");

    const dcImport = await ecosystemService.importCatalogStandards({
      format: "DUBLIN_CORE_XML",
      payload: `<?xml version="1.0"?>
        <oai_dc:dcCollection xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/">
          <oai_dc:dc>
            <dc:title>Designing Data-Intensive Applications</dc:title>
            <dc:creator>Martin Kleppmann</dc:creator>
            <dc:subject>Distributed Systems</dc:subject>
            <dc:identifier>9781449373320</dc:identifier>
            <dc:date>2017</dc:date>
          </oai_dc:dc>
        </oai_dc:dcCollection>`,
    });
    assert.equal(dcImport.imported, 1);
    assert.equal(dcImport.skipped, 0);
  } finally {
    db.query = origQuery;
  }
});

test("ecosystemService: SIP2 kiosk messages (93, 63, 17, 11, 09) validate AZ checksums and checkout/checkin state", async () => {
  const origQuery = db.query;
  const origWithTx = db.withTransaction;
  let copyStatus = "AVAILABLE";

  const verifySip2Checksum = (frame) => {
    const bodyWithoutChecksum = frame.slice(0, -4);
    const actualChecksum = frame.slice(-4);
    assert.equal(actualChecksum, ecosystemService.computeSip2Checksum(bodyWithoutChecksum));
  };

  db.query = async (sql, params = []) => {
    if (sql.includes("FROM members m") && sql.includes("member_code = ?")) {
      return [[{
        id: 5,
        member_code: "LIB-2026-00005",
        full_name: "Priya Patron",
        status: "ACTIVE",
        max_active_loans: 5,
      }]];
    }
    if (sql.includes("AS charged_count")) {
      return [[{ charged_count: 1, overdue_count: 0 }]];
    }
    if (sql.includes("AS fine_count")) {
      return [[{ fine_count: 0, unpaid_paise: 0 }]];
    }
    if (sql.includes("AS hold_count")) {
      return [[{ hold_count: 1 }]];
    }
    if (sql.includes("FROM book_copies bc") && sql.includes("JOIN branches br")) {
      return [[{
        id: 12,
        barcode: "BC-0012",
        book_title: "Operating Systems",
        status: copyStatus,
        shelf_location: "CS-A2",
        branch_name: "Main Library",
        active_due_date: null,
      }]];
    }
    return [[]];
  };

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql) => {
        if (sql.includes("FROM members m") && sql.includes("FOR UPDATE")) {
          return [[{
            id: 5,
            member_code: "LIB-2026-00005",
            status: "ACTIVE",
            max_active_loans: 5,
            loan_days: 14,
            fine_per_day_paise: 500,
            home_branch_id: 1,
          }]];
        }
        if (sql.includes("SELECT COUNT(*) AS cnt FROM borrowings")) {
          return [[{ cnt: 0 }]];
        }
        if (sql.includes("FROM book_copies bc") && sql.includes("FOR UPDATE")) {
          return [[{
            id: 12,
            book_id: 3,
            branch_id: 1,
            barcode: "BC-0012",
            book_title: "Operating Systems",
            shelf_location: "CS-A2",
            status: copyStatus,
            is_reference_only: 0,
            book_deleted_at: null,
          }]];
        }
        if (sql.includes("INSERT INTO borrowings")) {
          return [{ insertId: 700 }];
        }
        if (sql.includes("UPDATE book_copies SET status = 'ISSUED'")) {
          copyStatus = "ISSUED";
          return [{ affectedRows: 1 }];
        }
        if (sql.includes("FROM borrowings b") && sql.includes("FOR UPDATE")) {
          return [[{
            id: 700,
            member_id: 5,
            member_code: "LIB-2026-00005",
            copy_id: 12,
          }]];
        }
        if (sql.includes("UPDATE book_copies SET status = 'AVAILABLE'")) {
          copyStatus = "AVAILABLE";
          return [{ affectedRows: 1 }];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const res93 = await ecosystemService.processSip2Message("9300CNkiosk1|COsecret|CPdesk1|AY1AZ");
    assert.ok(res93.raw_response.startsWith("941"));
    verifySip2Checksum(res93.raw_response);

    const res63 = await ecosystemService.processSip2Message(
      "6300120261220    093000          AOlibrarium|AALIB-2026-00005|AY2AZ"
    );
    assert.ok(res63.raw_response.startsWith("64"));
    assert.equal(res63.parsed_response.valid_patron, true);
    assert.equal(res63.parsed_response.active_loans, 1);
    verifySip2Checksum(res63.raw_response);

    const res17 = await ecosystemService.processSip2Message(
      "1720261220    093000AOlibrarium|ABBC-0012|AY3AZ"
    );
    assert.ok(res17.raw_response.startsWith("1803"));
    assert.equal(res17.parsed_response.found, true);
    verifySip2Checksum(res17.raw_response);

    const res11 = await ecosystemService.processSip2Message(
      "11YN20261220    093000                  AOlibrarium|AALIB-2026-00005|ABBC-0012|AY4AZ"
    );
    assert.ok(res11.raw_response.startsWith("121"));
    assert.equal(res11.parsed_response.ok, true);
    assert.equal(copyStatus, "ISSUED");
    verifySip2Checksum(res11.raw_response);

    const res09 = await ecosystemService.processSip2Message(
      "09N20261220    093000                  APdesk1|AOlibrarium|ABBC-0012|AY5AZ"
    );
    assert.ok(res09.raw_response.startsWith("101"));
    assert.equal(res09.parsed_response.ok, true);
    assert.equal(copyStatus, "AVAILABLE");
    verifySip2Checksum(res09.raw_response);
  } finally {
    db.query = origQuery;
    db.withTransaction = origWithTx;
  }
});

test("ecosystemService DPDP compliance: export bundle and anonymize enforces 409 guard vs clean scrub", async () => {
  const origQuery = db.query;
  const origWithTx = db.withTransaction;
  let activeLoanCount = 1;
  let unpaidFineCount = 0;
  const txQueries = [];

  db.query = async (sql) => {
    if (sql.includes("SELECT * FROM members WHERE id = ?")) {
      return [[{
        id: 21,
        full_name: "Rohan Verma",
        email: "rohan@campus.edu",
        member_code: "LIB-2026-00021",
      }]];
    }
    if (sql.includes("INSERT INTO compliance_requests")) {
      return [{ insertId: 301 }];
    }
    if (sql.includes("INSERT INTO audit_logs")) {
      return [{ insertId: 1 }];
    }
    return [[]];
  };

  db.withTransaction = async (fn) => {
    const conn = {
      query: async (sql, params = []) => {
        txQueries.push({ sql, params });
        if (sql.includes("SELECT * FROM members WHERE id = ? FOR UPDATE")) {
          return [[{
            id: 21,
            full_name: "Rohan Verma",
            email: "rohan@campus.edu",
            status: "ACTIVE",
          }]];
        }
        if (sql.includes("FROM borrowings")) {
          return [[{ cnt: activeLoanCount }]];
        }
        if (sql.includes("FROM fines")) {
          return [[{ cnt: unpaidFineCount }]];
        }
        if (sql.includes("INSERT INTO compliance_requests")) {
          return [{ insertId: 302 }];
        }
        return [{ affectedRows: 1 }];
      },
    };
    return fn(conn);
  };

  try {
    const bundle = await ecosystemService.exportMemberComplianceBundle(21, {
      userId: 1,
      role: "LIBRARIAN",
    });
    assert.equal(bundle.member.id, 21);
    assert.equal(bundle.compliance_request_id, 301);
    assert.ok(Array.isArray(bundle.borrowings));
    assert.ok(Array.isArray(bundle.fines));

    await assert.rejects(
      () => ecosystemService.anonymizeMember(21, {}, { userId: 1, role: "LIBRARIAN" }),
      (err) => err.statusCode === 409 && err.code === "COMPLIANCE_BLOCKED"
    );

    activeLoanCount = 0;
    unpaidFineCount = 1;
    await assert.rejects(
      () => ecosystemService.anonymizeMember(21, {}, { userId: 1, role: "LIBRARIAN" }),
      (err) => err.statusCode === 409 && err.code === "COMPLIANCE_BLOCKED"
    );

    unpaidFineCount = 0;
    const scrubbed = await ecosystemService.anonymizeMember(
      21,
      { notes: "DPDP verified erasure" },
      { userId: 1, role: "LIBRARIAN" }
    );
    assert.equal(scrubbed.anonymized, true);
    assert.equal(scrubbed.full_name, "Anonymized Patron #21");
    assert.equal(scrubbed.email, "anon-21@redacted.local");
    assert.equal(scrubbed.status, "SUSPENDED");
    assert.ok(txQueries.some((q) => q.sql.includes("UPDATE member_cards")));
  } finally {
    db.query = origQuery;
    db.withTransaction = origWithTx;
  }
});

test("ecosystemService: smart fuzzy search, OCR ISBN parser, and 90-day demand forecasting", async () => {
  const origQuery = db.query;

  db.query = async (sql) => {
    if (sql.includes("FROM books") && sql.includes("call_number")) {
      return [[
        {
          id: 10,
          public_id: "01BK10",
          title: "Introduction to Algorithms",
          author: "Thomas Cormen",
          category: "Computer Science",
          isbn: "0262033844",
          isbn_10: "0262033844",
          isbn_13: "9780262033848",
          quantity: 2,
          available: 0,
          published_year: 2009,
          call_number: "QA76.6",
          format: "PRINT",
        },
        {
          id: 11,
          public_id: "01BK11",
          title: "World History Atlas",
          author: "Jane Doe",
          category: "History",
          isbn: "0140449132",
          isbn_10: "0140449132",
          isbn_13: "9780140449136",
          quantity: 3,
          available: 3,
          published_year: 2015,
          call_number: "G1019",
          format: "PRINT",
        },
      ]];
    }
    if (sql.includes("INSERT INTO ai_search_logs")) {
      return [{ insertId: 1 }];
    }
    if (sql.includes("FROM books") && sql.includes("isbn_10")) {
      return [[{
        id: 10,
        title: "Introduction to Algorithms",
        author: "Thomas Cormen",
        category: "Computer Science",
        isbn: "0262033844",
        isbn_10: "0262033844",
        isbn_13: "9780262033848",
        quantity: 2,
        available: 0,
      }]];
    }
    if (sql.includes("SELECT id, title, author, category, isbn, isbn_13, quantity, available")) {
      return [[
        {
          id: 10,
          title: "Introduction to Algorithms",
          author: "Thomas Cormen",
          category: "Computer Science",
          isbn: "0262033844",
          isbn_13: "9780262033848",
          quantity: 2,
          available: 0,
        },
        {
          id: 11,
          title: "World History Atlas",
          author: "Jane Doe",
          category: "History",
          isbn: "0140449132",
          isbn_13: "9780140449136",
          quantity: 3,
          available: 3,
        },
      ]];
    }
    if (sql.includes("AS borrows_90d")) {
      return [[{ book_id: 10, borrows_90d: 15 }]];
    }
    if (sql.includes("AS active_holds")) {
      return [[{ book_id: 10, active_holds: 3 }]];
    }
    if (sql.includes("AS total_votes")) {
      return [[{ title: "Introduction to Algorithms", isbn: "9780262033848", total_votes: 4 }]];
    }
    return [[]];
  };

  try {
    // Typo query: "Algortihms" -> "algorithms" (transposition distance 1)
    const searchRes = await ecosystemService.smartSearchCatalog("Algortihms");
    assert.equal(searchRes.mode, "TYPO_TOLERANT");
    assert.equal(searchRes.total, 1);
    assert.equal(searchRes.results[0].id, 10);
    assert.ok(searchRes.results[0].score > 0);
    assert.equal(searchRes.results[0].matched_terms[0].distance, 1);

    // OCR scan with 1 valid ISBN-13, 1 valid ISBN-10, and 1 invalid check digit
    const ocrRes = await ecosystemService.parseOcrIsbns(
      "ISBN-13: 978-0-262-03384-8\nLegacy: 0-13-235088-2\nInvalid: 978-0-13-449416-9"
    );
    assert.equal(ocrRes.valid_isbns.length, 2);
    assert.equal(ocrRes.valid_isbns[0].isbn13, "9780262033848");
    assert.equal(ocrRes.valid_isbns[1].isbn10, "0132350882");
    assert.equal(ocrRes.existing_matches.length, 1);
    assert.equal(ocrRes.existing_matches[0].id, 10);

    // Demand forecast: 15*1.5 + 3*3 + 4*2 + 2.5 = 42.0; target = ceil(15/5)+3+floor(4/2) = 8 => +6 copies
    const forecast = await ecosystemService.getDemandForecast();
    assert.equal(forecast.horizon_days, 90);
    assert.equal(forecast.recommendations[0].book_id, 10);
    assert.equal(forecast.recommendations[0].demand_index, 42);
    assert.equal(forecast.recommendations[0].recommended_additional_copies, 6);
    assert.equal(forecast.recommendations[1].recommended_additional_copies, 0);
  } finally {
    db.query = origQuery;
  }
});

test("Phase 4 OpenAPI 3.1: /api/v1/openapi.json parses cleanly and includes MFA, SSO, and Phase 4 Ecosystem/Compliance paths", async () => {
  const app = createApp();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const res = await fetch(`${baseUrl}/api/v1/openapi.json`);
    assert.equal(res.status, 200);
    const spec = await res.json();
    assert.equal(spec.openapi, "3.1.0");
    assert.ok(spec.paths && typeof spec.paths === "object");

    const mfaAndSsoPaths = [
      ["/auth/mfa/status", "get"],
      ["/auth/mfa/setup", "post"],
      ["/auth/mfa/verify", "post"],
      ["/auth/mfa/disable", "post"],
      ["/auth/sso/providers", "get"],
      ["/auth/sso/{code}/authorize", "get"],
      ["/auth/sso/{code}/callback", "post"],
    ];

    for (const [routePath, method] of mfaAndSsoPaths) {
      assert.ok(spec.paths[routePath], `Missing OpenAPI path: ${routePath}`);
      const op = spec.paths[routePath][method];
      assert.ok(op, `Missing ${method.toUpperCase()} operation for ${routePath}`);
      assert.ok(Array.isArray(op.tags) && op.tags.includes("Auth"), `${routePath} must have Auth tag`);
      assert.ok(op.responses && op.responses["200"], `${routePath} must document 200 response`);
    }

    assert.ok(spec.paths["/auth/mfa/verify"].post.responses["401"]);
    assert.ok(spec.paths["/auth/mfa/verify"].post.requestBody?.content?.["application/json"]?.schema?.properties?.code);
    assert.ok(spec.paths["/auth/mfa/disable"].post.responses["401"]);
    assert.ok(spec.paths["/auth/mfa/disable"].post.requestBody?.content?.["application/json"]?.schema?.properties?.code);

    assert.deepEqual(spec.paths["/auth/sso/providers"].get.security, []);
    assert.deepEqual(spec.paths["/auth/sso/{code}/authorize"].get.security, []);
    assert.ok(
      spec.paths["/auth/sso/{code}/authorize"].get.parameters.some(
        (p) => p.name === "redirect_uri" && p.in === "query"
      )
    );
    assert.deepEqual(spec.paths["/auth/sso/{code}/callback"].post.security, []);
    assert.ok(spec.paths["/auth/sso/{code}/callback"].post.responses["401"]);
    const callbackProps =
      spec.paths["/auth/sso/{code}/callback"].post.requestBody?.content?.["application/json"]?.schema?.properties;
    for (const prop of ["email", "full_name", "sub", "state", "signature", "id_token_claims"]) {
      assert.ok(callbackProps && callbackProps[prop], `Missing SSO callback property: ${prop}`);
    }
    const audSchema = callbackProps.id_token_claims?.properties?.aud;
    assert.ok(Array.isArray(audSchema?.oneOf) && audSchema.oneOf.length === 2);

    const phase4Paths = [
      "/metrics",
      "/ecosystem/telemetry",
      "/ecosystem/sso-providers",
      "/ecosystem/sso-providers/{id}/toggle",
      "/ecosystem/webhooks",
      "/ecosystem/webhooks/{id}/toggle",
      "/ecosystem/webhooks/{id}",
      "/ecosystem/webhooks/{id}/test",
      "/ecosystem/catalog/export/dublin-core",
      "/ecosystem/catalog/export/marc21",
      "/ecosystem/catalog/import/standards",
      "/ecosystem/sip2/message",
      "/compliance/requests",
      "/compliance/members/{id}/export",
      "/compliance/members/{id}/anonymize",
      "/ecosystem/search/smart",
      "/ecosystem/ocr/isbn-parse",
      "/ecosystem/forecasting/demand",
    ];

    for (const routePath of phase4Paths) {
      assert.ok(spec.paths[routePath], `Missing Phase 4 OpenAPI path: ${routePath}`);
    }
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test("RBAC lockdown: STUDENT role is denied admin/staff permissions and search omits member/borrowing records", async () => {
  const { authorize } = require("../src/middleware/authorize");
  const { globalSearch } = require("../src/controllers/searchController");

  const deniedPerms = [
    "spaces:manage",
    "transfers:create",
    "settings:write",
    "ecosystem:manage",
    "compliance:manage",
  ];

  for (const perm of deniedPerms) {
    let statusCode = 200;
    let body = null;
    const middleware = authorize(perm);
    const req = { user: { id: 99, role: "Student" } };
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
    middleware(req, res, () => {
      throw new Error(`Expected Student to be blocked from ${perm}`);
    });
    assert.equal(statusCode, 403);
    assert.equal(body?.error?.code, "FORBIDDEN");
  }

  const origQuery = db.query;
  const queries = [];
  db.query = async (sql) => {
    queries.push(sql);
    if (sql.includes("FROM books")) {
      return [[{ id: 1, title: "Clean Code", author: "Robert Martin" }]];
    }
    return [[]];
  };

  try {
    let payload = null;
    const req = { query: { q: "clean" }, user: { id: 99, role: "Student" } };
    const res = {
      json(data) {
        payload = data;
      },
      status() {
        return this;
      },
    };
    await globalSearch(req, res);
    assert.equal(payload.length, 1);
    assert.equal(payload[0].type, "book");
    assert.ok(!queries.some((sql) => sql.includes("FROM members")));
    assert.ok(!queries.some((sql) => sql.includes("FROM borrowings")));
  } finally {
    db.query = origQuery;
  }
});

test("patronScope: resolves/links existing member by email, auto-creates student patron, and isolates Student views", async () => {
  const patronScope = require("../src/utils/patronScope");
  const { getDashboard } = require("../src/controllers/dashboardController");
  const circulationController = require("../src/modules/circulation/circulation.controller");

  const fakeConn = [];
  const executor = {
    query: async (sql, params = []) => {
      fakeConn.push({ sql, params });
      if (sql.includes("WHERE user_id = ?")) return [[]];
      if (sql.includes("WHERE LOWER(email) = ?")) {
        return [[{ id: 19, member_code: "LIB-2026-00019", full_name: "Demo Student", email: "student@librarium.edu", status: "ACTIVE", user_id: null }]];
      }
      return [{ affectedRows: 1 }];
    },
  };

  const linked = await patronScope.resolveMemberForUser(
    { id: 21, email: "student@librarium.edu", full_name: "Demo Student", role: "Student" },
    { autoCreate: true, executor }
  );
  assert.equal(linked.id, 19);
  assert.equal(linked.user_id, 21);
  assert.ok(fakeConn.some((q) => q.sql.includes("UPDATE members SET user_id = ?")));

  const origQuery = db.query;
  db.query = async (sql) => {
    if (sql.includes("WHERE user_id = ?")) return [[{ id: 19, member_code: "LIB-2026-00019", user_id: 21 }]];
    if (sql.includes("FROM borrowings WHERE id = ?")) return [[{ member_id: 999 }]];
    if (sql.includes("COUNT(*) AS totalBooks")) return [[{ totalBooks: 10 }]];
    if (sql.includes("COUNT(*) AS issuedBooks")) return [[{ issuedBooks: 1 }]];
    if (sql.includes("COUNT(*) AS overdueBooks")) return [[{ overdueBooks: 0 }]];
    return [[]];
  };

  try {
    let dashPayload = null;
    await getDashboard(
      { user: { id: 21, role: "Student" } },
      { json: (d) => { dashPayload = d; }, status() { return this; } }
    );
    assert.equal(dashPayload.totalMembers, 0);
    assert.deepEqual(dashPayload.recentMembers, []);
    assert.deepEqual(dashPayload.recentBorrowings, []);
    assert.deepEqual(dashPayload.overdueList, []);
    assert.equal(dashPayload.issuedBooks, 1);

    let renewErr = null;
    await circulationController.renewBorrowing(
      { params: { id: "55" }, user: { id: 21, role: "Student" }, ip: "127.0.0.1", id: "req-1" },
      { status() { return this; }, json() { return this; } },
      (err) => { renewErr = err; }
    );
    assert.equal(renewErr?.statusCode, 403);
    assert.equal(renewErr?.code, "FORBIDDEN");
  } finally {
    db.query = origQuery;
  }
});
