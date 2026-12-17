const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const BCRYPT_COST = 12;
const MIGRATIONS_DIR = path.join(__dirname, "migrations");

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

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      if (sql.trim()) {
        await conn.query(sql);
      }
      console.log(`[migrate] Applied ${file}`);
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

module.exports = { migrate, hashLegacyPasswords };
