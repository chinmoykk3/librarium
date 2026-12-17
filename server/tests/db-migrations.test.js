process.env.NODE_ENV = "test";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const bcrypt = require("bcryptjs");

const db = require("../src/config/db");
const { hashLegacyPasswords } = require("../src/db/migrate");

test("db.withTransaction commits on resolve and always releases connection", async (t) => {
  const events = [];
  const fakeConn = {
    async beginTransaction() {
      events.push("begin");
    },
    async query(sql) {
      events.push(`query:${sql}`);
      return [[{ ok: 1 }]];
    },
    async commit() {
      events.push("commit");
    },
    async rollback() {
      events.push("rollback");
    },
    release() {
      events.push("release");
    },
  };

  t.mock.method(db, "getConnection", async () => fakeConn);

  const result = await db.withTransaction(async (conn) => {
    await conn.query("SELECT 1");
    return "committed-ok";
  });

  assert.equal(result, "committed-ok");
  assert.deepEqual(events, ["begin", "query:SELECT 1", "commit", "release"]);
});

test("db.withTransaction rolls back on error, rethrows original error, and releases connection", async (t) => {
  const events = [];
  const fakeConn = {
    async beginTransaction() {
      events.push("begin");
    },
    async commit() {
      events.push("commit");
    },
    async rollback() {
      events.push("rollback");
    },
    release() {
      events.push("release");
    },
  };

  t.mock.method(db, "getConnection", async () => fakeConn);

  await assert.rejects(
    db.withTransaction(async () => {
      throw new Error("boom");
    }),
    /boom/,
  );

  assert.deepEqual(events, ["begin", "rollback", "release"]);
});

test("hashLegacyPasswords upgrades plaintext passwords to bcrypt cost 12 and skips existing $2 hashes", async () => {
  const existingHash = await bcrypt.hash("already-hashed", 12);
  const updated = [];
  const txEvents = [];

  const fakeConn = {
    async query(sql, params) {
      if (sql.startsWith("SELECT id, password FROM users")) {
        return [
          [
            { id: 1, password: "legacy_plaintext_1" },
            { id: 2, password: existingHash },
            { id: 3, password: "legacy_plaintext_2" },
          ],
        ];
      }
      if (sql.startsWith("UPDATE users SET password")) {
        updated.push({ id: params[1], hash: params[0] });
        return [{ affectedRows: 1 }];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
    async beginTransaction() {
      txEvents.push("begin");
    },
    async commit() {
      txEvents.push("commit");
    },
    async rollback() {
      txEvents.push("rollback");
    },
  };

  const count = await hashLegacyPasswords(fakeConn);
  assert.equal(count, 2);
  assert.deepEqual(txEvents, ["begin", "commit"]);
  assert.equal(updated.length, 2);
  assert.equal(updated[0].id, 1);
  assert.equal(updated[1].id, 3);
  assert.ok(updated[0].hash.startsWith("$2a$12$") || updated[0].hash.startsWith("$2b$12$"));
  assert.equal(await bcrypt.compare("legacy_plaintext_1", updated[0].hash), true);
  assert.equal(await bcrypt.compare("legacy_plaintext_2", updated[1].hash), true);
});

test("SQL migration files cover all 7 tables, foreign keys, and idempotent settings seed", () => {
  const schemaPath = path.join(__dirname, "../src/db/migrations/001_initial_schema.sql");
  const seedPath = path.join(__dirname, "../src/db/migrations/002_seed_defaults.sql");

  const schemaSql = fs.readFileSync(schemaPath, "utf8");
  const seedSql = fs.readFileSync(seedPath, "utf8");

  for (const table of [
    "users",
    "books",
    "members",
    "borrowings",
    "settings",
    "activities",
    "notifications",
  ]) {
    assert.match(
      schemaSql,
      new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${table}\\b`, "i"),
      `Missing table ${table} in 001_initial_schema.sql`,
    );
  }

  assert.match(schemaSql, /ENGINE=InnoDB/i);
  assert.match(schemaSql, /utf8mb4/i);
  assert.match(schemaSql, /FOREIGN KEY\s*\(member_id\)\s*REFERENCES\s+members/i);
  assert.match(schemaSql, /FOREIGN KEY\s*\(book_id\)\s*REFERENCES\s+books/i);

  assert.match(seedSql, /INSERT INTO settings/i);
  assert.match(seedSql, /ON DUPLICATE KEY UPDATE/i);
});
