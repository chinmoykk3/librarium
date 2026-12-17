const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const BCRYPT_COST = 12;
const DEFAULT_SETTINGS_SQL = path.join(
  __dirname,
  "migrations",
  "002_seed_defaults.sql",
);

/**
 * Seeds default `settings` row (`id=1`) and creates a default Admin user
 * if no Admin account exists yet.
 */
async function seed() {
  const dbName = process.env.DB_NAME;
  if (!dbName) {
    throw new Error("DB_NAME environment variable is required");
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    database: dbName,
    multipleStatements: true,
  });

  try {
    const settingsSql = fs.readFileSync(DEFAULT_SETTINGS_SQL, "utf8");
    if (settingsSql.trim()) {
      await conn.query(settingsSql);
    }
    console.log("[seed] Ensured default settings row (id=1).");

    const [existingAdmins] = await conn.query(
      "SELECT id, email FROM users WHERE role = 'Admin' LIMIT 1",
    );

    if (existingAdmins.length > 0) {
      console.log(
        `[seed] Admin user already exists (${existingAdmins[0].email}); skipping default Admin creation.`,
      );
      return;
    }

    const adminName = process.env.SEED_ADMIN_NAME || "System Administrator";
    const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@librarium.local";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Admin@123456";
    const adminPhone = process.env.SEED_ADMIN_PHONE || "+91 00000 00000";

    const [emailMatches] = await conn.query(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [adminEmail],
    );

    if (emailMatches.length > 0) {
      console.log(
        `[seed] User with email ${adminEmail} already exists; skipping default Admin insertion.`,
      );
      return;
    }

    const passwordHash = await bcrypt.hash(adminPassword, BCRYPT_COST);

    await conn.query(
      `INSERT INTO users (full_name, email, password, phone, role)
       VALUES (?, ?, ?, ?, 'Admin')`,
      [adminName, adminEmail, passwordHash, adminPhone],
    );

    console.log(`[seed] Created default Admin user (${adminEmail}).`);
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  seed()
    .then(() => {
      console.log("[seed] Database seeding complete.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("[seed] Seeding failed:", err.message);
      process.exit(1);
    });
}

module.exports = { seed };
