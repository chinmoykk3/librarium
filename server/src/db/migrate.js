const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");
const { validateIsbn } = require("../utils/isbn");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const BCRYPT_COST = 12;
const MIGRATIONS_DIR = path.join(__dirname, "migrations");
const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * Generates a 26-character Crockford Base32 ULID string for public_id columns.
 *
 * @param {number} [nowMs=Date.now()]
 * @returns {string}
 */
function generateUlid(nowMs = Date.now()) {
  let time = Math.max(0, Math.floor(nowMs));
  let timeChars = "";
  for (let i = 0; i < 10; i += 1) {
    timeChars = CROCKFORD_BASE32[time % 32] + timeChars;
    time = Math.floor(time / 32);
  }

  const randomBytes = crypto.randomBytes(10);
  let randChars = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of randomBytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      randChars += CROCKFORD_BASE32[(buffer >>> bits) & 31];
    }
  }

  return (timeChars + randChars).slice(0, 26);
}

/**
 * Creates a dedicated MySQL connection with `multipleStatements: true` for running SQL migrations.
 * Kept isolated from runtime `src/config/db.js` pool.
 *
 * @param {string} [database]
 * @returns {Promise<import("mysql2/promise").Connection>}
 */
async function createMigrationConnection(database) {
  return mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    database,
    multipleStatements: true,
  });
}

async function columnExists(conn, dbName, tableName, columnName) {
  const [rows] = await conn.query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?
     LIMIT 1`,
    [dbName, tableName, columnName],
  );
  return rows.length > 0;
}

async function indexExists(conn, dbName, tableName, indexName) {
  const [rows] = await conn.query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?
     LIMIT 1`,
    [dbName, tableName, indexName],
  );
  return rows.length > 0;
}

async function constraintExists(conn, dbName, tableName, constraintName) {
  const [rows] = await conn.query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?
     LIMIT 1`,
    [dbName, tableName, constraintName],
  );
  return rows.length > 0;
}

async function ensureColumn(conn, dbName, tableName, columnName, definitionSql) {
  const exists = await columnExists(conn, dbName, tableName, columnName);
  if (!exists) {
    await conn.query(
      `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definitionSql}`,
    );
  }
}

async function ensureIndex(conn, dbName, tableName, indexName, indexClauseSql) {
  const exists = await indexExists(conn, dbName, tableName, indexName);
  if (!exists) {
    await conn.query(`ALTER TABLE \`${tableName}\` ADD ${indexClauseSql}`);
  }
}

async function ensureConstraint(
  conn,
  dbName,
  tableName,
  constraintName,
  constraintClauseSql,
) {
  const exists = await constraintExists(conn, dbName, tableName, constraintName);
  if (!exists) {
    await conn.query(
      `ALTER TABLE \`${tableName}\` ADD CONSTRAINT \`${constraintName}\` ${constraintClauseSql}`,
    );
  }
}

/**
 * Idempotently evolves existing Phase 0 tables (`users`, `books`, `members`,
 * `borrowings`, `notifications`) to Phase 1 schema using INFORMATION_SCHEMA guards.
 *
 * @param {import("mysql2/promise").Connection} conn
 * @param {string} dbName
 */
async function applyPhase1SchemaEvolution(conn, dbName) {
  // 1. users
  await ensureColumn(conn, dbName, "users", "public_id", "CHAR(26) NULL");
  await ensureColumn(
    conn,
    dbName,
    "users",
    "status",
    "ENUM('ACTIVE','LOCKED','DISABLED') NOT NULL DEFAULT 'ACTIVE'",
  );
  await ensureColumn(
    conn,
    dbName,
    "users",
    "failed_logins",
    "SMALLINT UNSIGNED NOT NULL DEFAULT 0",
  );
  await ensureColumn(conn, dbName, "users", "locked_until", "DATETIME NULL");
  await ensureColumn(conn, dbName, "users", "last_login_at", "DATETIME NULL");
  await ensureColumn(
    conn,
    dbName,
    "users",
    "created_at",
    "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP",
  );
  await ensureColumn(
    conn,
    dbName,
    "users",
    "updated_at",
    "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
  );
  await ensureIndex(
    conn,
    dbName,
    "users",
    "uq_users_public_id",
    "UNIQUE KEY `uq_users_public_id` (`public_id`)",
  );

  // 2. books
  await ensureColumn(conn, dbName, "books", "public_id", "CHAR(26) NULL");
  await ensureColumn(conn, dbName, "books", "isbn_10", "CHAR(10) NULL");
  await ensureColumn(conn, dbName, "books", "isbn_13", "CHAR(13) NULL");
  await ensureColumn(conn, dbName, "books", "call_number", "VARCHAR(64) NULL");
  await ensureColumn(
    conn,
    dbName,
    "books",
    "format",
    "ENUM('HARDCOVER','PAPERBACK','REFERENCE','PERIODICAL','EBOOK','AV') NOT NULL DEFAULT 'PAPERBACK'",
  );
  await ensureColumn(conn, dbName, "books", "description", "TEXT NULL");
  await ensureColumn(
    conn,
    dbName,
    "books",
    "replacement_cost_paise",
    "INT UNSIGNED NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    conn,
    dbName,
    "books",
    "is_reference_only",
    "TINYINT(1) NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    conn,
    dbName,
    "books",
    "created_at",
    "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP",
  );
  await ensureColumn(
    conn,
    dbName,
    "books",
    "updated_at",
    "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
  );
  await ensureColumn(conn, dbName, "books", "deleted_at", "DATETIME NULL");
  await ensureIndex(
    conn,
    dbName,
    "books",
    "uq_books_public_id",
    "UNIQUE KEY `uq_books_public_id` (`public_id`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "books",
    "idx_books_isbn_10",
    "KEY `idx_books_isbn_10` (`isbn_10`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "books",
    "uq_books_isbn_13",
    "UNIQUE KEY `uq_books_isbn_13` (`isbn_13`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "books",
    "idx_books_call",
    "KEY `idx_books_call` (`call_number`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "books",
    "idx_books_deleted_at",
    "KEY `idx_books_deleted_at` (`deleted_at`)",
  );

  // 3. members
  await ensureColumn(conn, dbName, "members", "public_id", "CHAR(26) NULL");
  await ensureColumn(conn, dbName, "members", "member_code", "VARCHAR(32) NULL");
  await ensureColumn(conn, dbName, "members", "user_id", "INT NULL");
  await ensureColumn(
    conn,
    dbName,
    "members",
    "home_branch_id",
    "BIGINT UNSIGNED NULL DEFAULT 1",
  );
  await ensureColumn(conn, dbName, "members", "tier_id", "BIGINT UNSIGNED NULL");
  await ensureColumn(conn, dbName, "members", "department", "VARCHAR(100) NULL");
  await ensureColumn(conn, dbName, "members", "expiry_date", "DATE NULL");
  await ensureColumn(
    conn,
    dbName,
    "members",
    "status",
    "ENUM('ACTIVE','SUSPENDED','EXPIRED','ALUMNI','CLEARED') NOT NULL DEFAULT 'ACTIVE'",
  );
  await ensureColumn(
    conn,
    dbName,
    "members",
    "created_at",
    "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP",
  );
  await ensureColumn(
    conn,
    dbName,
    "members",
    "updated_at",
    "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
  );
  await ensureColumn(conn, dbName, "members", "deleted_at", "DATETIME NULL");
  await ensureIndex(
    conn,
    dbName,
    "members",
    "uq_members_public_id",
    "UNIQUE KEY `uq_members_public_id` (`public_id`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "members",
    "uq_members_member_code",
    "UNIQUE KEY `uq_members_member_code` (`member_code`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "members",
    "uq_members_user_id",
    "UNIQUE KEY `uq_members_user_id` (`user_id`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "members",
    "idx_members_branch",
    "KEY `idx_members_branch` (`home_branch_id`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "members",
    "idx_members_tier",
    "KEY `idx_members_tier` (`tier_id`)",
  );
  await ensureConstraint(
    conn,
    dbName,
    "members",
    "fk_members_user",
    "FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL",
  );
  await ensureConstraint(
    conn,
    dbName,
    "members",
    "fk_members_home_branch",
    "FOREIGN KEY (`home_branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT",
  );
  await ensureConstraint(
    conn,
    dbName,
    "members",
    "fk_members_tier",
    "FOREIGN KEY (`tier_id`) REFERENCES `membership_tiers` (`id`) ON DELETE RESTRICT",
  );

  // 4. borrowings
  await ensureColumn(conn, dbName, "borrowings", "copy_id", "BIGINT UNSIGNED NULL");
  await ensureColumn(
    conn,
    dbName,
    "borrowings",
    "branch_id",
    "BIGINT UNSIGNED NULL DEFAULT 1",
  );
  await ensureColumn(conn, dbName, "borrowings", "issued_by_user_id", "INT NULL");
  await ensureColumn(conn, dbName, "borrowings", "returned_by_user_id", "INT NULL");
  await ensureColumn(
    conn,
    dbName,
    "borrowings",
    "renewal_count",
    "TINYINT UNSIGNED NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    conn,
    dbName,
    "borrowings",
    "return_condition",
    "ENUM('NEW','GOOD','FAIR','DAMAGED','LOST') NULL",
  );
  await ensureColumn(
    conn,
    dbName,
    "borrowings",
    "fine_rate_snapshot_paise",
    "INT UNSIGNED NOT NULL DEFAULT 500",
  );
  await ensureColumn(conn, dbName, "borrowings", "notes", "VARCHAR(500) NULL");
  await ensureColumn(
    conn,
    dbName,
    "borrowings",
    "created_at",
    "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP",
  );
  await ensureColumn(
    conn,
    dbName,
    "borrowings",
    "updated_at",
    "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
  );
  await ensureIndex(
    conn,
    dbName,
    "borrowings",
    "idx_borrowings_copy",
    "KEY `idx_borrowings_copy` (`copy_id`)",
  );
  await ensureIndex(
    conn,
    dbName,
    "borrowings",
    "idx_borrowings_branch",
    "KEY `idx_borrowings_branch` (`branch_id`)",
  );
  await ensureConstraint(
    conn,
    dbName,
    "borrowings",
    "fk_borrowings_copy",
    "FOREIGN KEY (`copy_id`) REFERENCES `book_copies` (`id`) ON DELETE RESTRICT",
  );
  await ensureConstraint(
    conn,
    dbName,
    "borrowings",
    "fk_borrowings_branch",
    "FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT",
  );
  await ensureConstraint(
    conn,
    dbName,
    "borrowings",
    "fk_borrowings_issued_by",
    "FOREIGN KEY (`issued_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL",
  );
  await ensureConstraint(
    conn,
    dbName,
    "borrowings",
    "fk_borrowings_returned_by",
    "FOREIGN KEY (`returned_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL",
  );

  // 5. notifications
  await ensureColumn(
    conn,
    dbName,
    "notifications",
    "user_id",
    "BIGINT UNSIGNED NULL",
  );
  await ensureIndex(
    conn,
    dbName,
    "notifications",
    "idx_notifications_user_read",
    "KEY `idx_notifications_user_read` (`user_id`, `is_read`, `created_at`)",
  );

  // 6. payments (Phase 2 online order fine allocation metadata)
  await ensureColumn(
    conn,
    dbName,
    "payments",
    "order_fine_ids_json",
    "JSON NULL",
  );
}

function resolveTierCode(membershipType) {
  const normalized = String(membershipType || "").trim().toLowerCase();
  if (normalized === "student") return "STUDENT";
  if (normalized === "faculty" || normalized === "staff" || normalized === "teacher") {
    return "FACULTY";
  }
  if (normalized === "alumni") return "ALUMNI";
  if (normalized === "public" || normalized === "guest") return "PUBLIC";
  return "STANDARD";
}

/**
 * Idempotently backfills Phase 1 columns and tables (`public_id`, `book_copies`,
 * `members.member_code/tier_id/home_branch_id`, `borrowings.copy_id/branch_id`,
 * and `fines` from legacy `borrowings.fine > 0`) without altering existing data semantics.
 *
 * @param {import("mysql2/promise").Connection} conn
 */
async function backfillPhase1Data(conn) {
  // 1. Backfill users.public_id
  const [usersWithoutPublicId] = await conn.query(
    "SELECT id FROM users WHERE public_id IS NULL OR public_id = ''",
  );
  for (const user of usersWithoutPublicId) {
    await conn.query("UPDATE users SET public_id = ? WHERE id = ?", [
      generateUlid(),
      user.id,
    ]);
  }

  // 2. Backfill books.public_id, isbn_10/isbn_13, and book_copies
  const [books] = await conn.query(
    "SELECT id, public_id, isbn, isbn_10, isbn_13, quantity, available FROM books ORDER BY id ASC",
  );
  for (const book of books) {
    const updates = [];
    const params = [];

    if (!book.public_id) {
      updates.push("public_id = ?");
      params.push(generateUlid());
    }

    let parsedIsbn = null;
    if (book.isbn && (!book.isbn_10 || !book.isbn_13)) {
      const check = validateIsbn(book.isbn);
      if (check.valid) {
        parsedIsbn = check;
      }
    }

    if (parsedIsbn) {
      if (!book.isbn_10 && parsedIsbn.isbn10) {
        updates.push("isbn_10 = ?");
        params.push(parsedIsbn.isbn10);
      }
      if (!book.isbn_13 && parsedIsbn.isbn13) {
        const [dupIsbn13] = await conn.query(
          "SELECT id FROM books WHERE isbn_13 = ? AND id <> ? LIMIT 1",
          [parsedIsbn.isbn13, book.id],
        );
        if (dupIsbn13.length === 0) {
          updates.push("isbn_13 = ?");
          params.push(parsedIsbn.isbn13);
        }
      }
    }

    if (updates.length > 0) {
      params.push(book.id);
      await conn.query(
        `UPDATE books SET ${updates.join(", ")} WHERE id = ?`,
        params,
      );
    }

    const [[existingCopies]] = await conn.query(
      "SELECT COUNT(*) AS total FROM book_copies WHERE book_id = ?",
      [book.id],
    );

    if (Number(existingCopies?.total || 0) === 0) {
      const totalQty = Math.max(0, Number(book.quantity) || 0);
      const availQty = Math.min(totalQty, Math.max(0, Number(book.available) || 0));

      for (let seq = 1; seq <= totalQty; seq += 1) {
        const status = seq <= availQty ? "AVAILABLE" : "ISSUED";
        const barcode = `ACC-${book.id}-${seq}`;
        await conn.query(
          `INSERT IGNORE INTO book_copies
           (book_id, branch_id, barcode, condition_grade, status)
           VALUES (?, 1, ?, 'GOOD', ?)`,
          [book.id, barcode, status],
        );
      }
    }
  }

  // 3. Backfill members.public_id, member_code, home_branch_id, tier_id
  const [tiers] = await conn.query("SELECT id, code FROM membership_tiers");
  const tierByCode = new Map(
    tiers.map((tier) => [String(tier.code).toUpperCase(), tier.id]),
  );
  const fallbackTierId =
    tierByCode.get("STANDARD") ||
    tierByCode.get("STUDENT") ||
    tiers[0]?.id ||
    null;

  const [members] = await conn.query(
    `SELECT id, public_id, member_code, home_branch_id, tier_id, membership_type
     FROM members
     ORDER BY id ASC`,
  );
  for (const member of members) {
    const updates = [];
    const params = [];

    if (!member.public_id) {
      updates.push("public_id = ?");
      params.push(generateUlid());
    }
    if (!member.member_code) {
      updates.push("member_code = ?");
      params.push(`LIB-2026-${String(member.id).padStart(5, "0")}`);
    }
    if (!member.home_branch_id) {
      updates.push("home_branch_id = ?");
      params.push(1);
    }
    if (!member.tier_id && fallbackTierId) {
      const tierCode = resolveTierCode(member.membership_type);
      const resolvedTierId = tierByCode.get(tierCode) || fallbackTierId;
      updates.push("tier_id = ?");
      params.push(resolvedTierId);
    }

    if (updates.length > 0) {
      params.push(member.id);
      await conn.query(
        `UPDATE members SET ${updates.join(", ")} WHERE id = ?`,
        params,
      );
    }
  }

  // 4. Backfill borrowings.branch_id and copy_id
  await conn.query("UPDATE borrowings SET branch_id = 1 WHERE branch_id IS NULL");

  const [borrowingsWithoutCopy] = await conn.query(
    `SELECT id, book_id, status
     FROM borrowings
     WHERE copy_id IS NULL
     ORDER BY id ASC`,
  );
  for (const borrowing of borrowingsWithoutCopy) {
    const isActive = ["ISSUED", "OVERDUE"].includes(
      String(borrowing.status || "").toUpperCase(),
    );
    const [candidateCopies] = await conn.query(
      isActive
        ? `SELECT bc.id
           FROM book_copies bc
           LEFT JOIN borrowings b
             ON b.copy_id = bc.id AND UPPER(b.status) IN ('ISSUED', 'OVERDUE')
           WHERE bc.book_id = ? AND b.id IS NULL
           ORDER BY (bc.status = 'ISSUED') DESC, bc.id ASC
           LIMIT 1`
        : `SELECT id
           FROM book_copies
           WHERE book_id = ?
           ORDER BY id ASC
           LIMIT 1`,
      [borrowing.book_id],
    );

    if (candidateCopies.length > 0) {
      await conn.query("UPDATE borrowings SET copy_id = ? WHERE id = ?", [
        candidateCopies[0].id,
        borrowing.id,
      ]);
    }
  }

  // 5. Backfill fines from legacy borrowings.fine > 0
  const [legacyFineBorrowings] = await conn.query(
    `SELECT
       b.id,
       b.member_id,
       b.due_date,
       b.return_date,
       b.fine,
       b.fine_paid,
       b.updated_at,
       GREATEST(DATEDIFF(COALESCE(b.return_date, CURDATE()), b.due_date), 0) AS late_days
     FROM borrowings b
     LEFT JOIN fines f ON f.borrowing_id = b.id
     WHERE b.fine > 0 AND f.id IS NULL
     ORDER BY b.id ASC`,
  );
  for (const row of legacyFineBorrowings) {
    const assessedPaise = Math.max(0, Math.round(Number(row.fine) * 100));
    if (assessedPaise === 0) continue;
    const isPaid = Boolean(row.fine_paid);
    const paidPaise = isPaid ? assessedPaise : 0;
    const status = isPaid ? "PAID" : "PENDING";
    const lateDays = Math.max(0, Number(row.late_days) || 0);
    const finalizedAt = row.return_date || (isPaid ? row.updated_at : null);

    await conn.query(
      `INSERT INTO fines
       (
         member_id,
         borrowing_id,
         fine_type,
         assessed_paise,
         paid_paise,
         waived_paise,
         late_days,
         status,
         finalized_at
       )
       VALUES (?, ?, 'LATE_RETURN', ?, ?, 0, ?, ?, ?)`,
      [
        row.member_id,
        row.id,
        assessedPaise,
        paidPaise,
        lateDays,
        status,
        finalizedAt,
      ],
    );
  }
}

/**
 * One-time helper to bcrypt-hash any legacy plaintext passwords in `users`
 * whose stored value does not already start with `$2`.
 *
 * @param {import("mysql2/promise").Connection} conn
 * @returns {Promise<number>} Count of upgraded user accounts
 */
async function hashLegacyPasswords(conn) {
  const [users] = await conn.query(
    "SELECT id, password FROM users WHERE password IS NOT NULL AND password <> '' AND password NOT LIKE '$2%'",
  );

  const legacyUsers = users.filter(
    (user) => typeof user.password === "string" && !user.password.startsWith("$2"),
  );

  if (legacyUsers.length === 0) {
    return 0;
  }

  await conn.beginTransaction();
  try {
    for (const user of legacyUsers) {
      const hashed = await bcrypt.hash(user.password, BCRYPT_COST);
      await conn.query("UPDATE users SET password = ? WHERE id = ?", [
        hashed,
        user.id,
      ]);
    }
    await conn.commit();
    return legacyUsers.length;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // Preserve the original error if rollback fails
    }
    throw err;
  }
}

/**
 * Ensures the target database exists, executes ordered SQL migration files,
 * applies idempotent Phase 1 schema alterations and data backfills,
 * and upgrades any legacy plaintext user passwords to bcrypt hashes.
 */
async function migrate() {
  const dbName = process.env.DB_NAME;
  if (!dbName) {
    throw new Error("DB_NAME environment variable is required");
  }

  const escapedDbName = dbName.replace(/`/g, "``");
  const bootstrapConn = await createMigrationConnection();
  try {
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${escapedDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await bootstrapConn.end();
  }

  const conn = await createMigrationConnection(dbName);
  try {
    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    let phase1Applied = false;

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      if (sql.trim()) {
        await conn.query(sql);
      }
      console.log(`[migrate] Applied ${file}`);

      if (file.startsWith("004_")) {
        await applyPhase1SchemaEvolution(conn, dbName);
        await backfillPhase1Data(conn);
        phase1Applied = true;
        console.log("[migrate] Applied Phase 1 schema evolution and backfills.");
      }
    }

    if (!phase1Applied) {
      await applyPhase1SchemaEvolution(conn, dbName);
      await backfillPhase1Data(conn);
      console.log("[migrate] Applied Phase 1 schema evolution and backfills.");
    }

    const upgradedCount = await hashLegacyPasswords(conn);
    console.log(
      `[migrate] Legacy plaintext passwords upgraded: ${upgradedCount}`,
    );
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  migrate()
    .then(() => {
      console.log("[migrate] Database migration complete.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("[migrate] Migration failed:", err.message);
      process.exit(1);
    });
}

module.exports = {
  migrate,
  hashLegacyPasswords,
  applyPhase1SchemaEvolution,
  backfillPhase1Data,
  generateUlid,
};
