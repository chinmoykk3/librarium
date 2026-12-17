# Librarium — Backend Architecture, Audit & Enterprise Replan

> **Document Status:** Canonical Backend Specification & Expansion Roadmap  
> **Application:** Librarium — Institutional Library Operations & Circulation Platform  
> **Current Stack:** Node.js · Express 4.22 · MySQL2 · JWT · Multer · bcryptjs · PDFKit · ExcelJS  
> **Target Stack:** Node.js (Modular Monolith) · Express · MySQL 8+ · Redis · BullMQ · Zod · Pino · OpenAPI 3.1 · S3-Compatible Storage  
> **Companion Document:** [DESIGN.md](./DESIGN.md)

---

## 1. Executive Summary

This document serves three purposes:

1. **Current-State Backend Reference:** Complete inventory of the existing `server/` codebase, its 12 route modules, middleware, services, and inferred 7-table MySQL schema.
2. **Engineering & Security Audit:** Verified findings covering authentication gaps, concurrency hazards, financial calculation bugs, unused dependencies, and architectural debt found directly in the current source files.
3. **Enterprise Replan & Feature Expansion:** A production-ready modular monolith redesign, normalized MySQL 8+ schema, REST API v1 specification, operational workflows, security hardening blueprint, comprehensive Integrated Library System (ILS) feature catalog, and a 5-phase implementation roadmap.

---

## 2. Current-State Backend Architecture

### 2.1 Existing Stack (`server/package.json`)

| Dependency | Version | Current Usage Status |
| :--- | :--- | :--- |
| `express` | `^4.22.2` | Active HTTP framework (`server/server.js`) |
| `mysql2` | `^3.22.5` | Active promise pool (`server/src/config/db.js`, `connectionLimit: 10`) |
| `jsonwebtoken` | `^9.0.3` | Active JWT signing (`7d` expiry) and partial verification |
| `bcryptjs` | `^2.4.3` | Active in `authController.js` (with plaintext fallback) |
| `multer` | `^1.4.5-lts.1` | Active in `bookRoutes.js` for cover uploads |
| `cors` | `^2.8.6` | Active globally with default open origin (`app.use(cors())`) |
| `dotenv` | `^16.6.1` | Active env loader |
| `exceljs` | `^4.4.0` | **Unused** (exports currently run client-side via `xlsx`) |
| `pdfkit` | `^0.19.1` | **Unused** (exports currently run client-side via `jspdf`) |
| `nodemon` | `^3.1.4` | Dev dependency (`npm run dev`) |

### 2.2 Existing Directory Structure

```text
server/
├── server.js                           # Express bootstrap, CORS, static /uploads, 12 routers
├── package.json
├── .env                                # PORT, DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET
└── src/
    ├── config/
    │   └── db.js                       # mysql2 promise connection pool
    ├── middleware/
    │   ├── auth.js                     # JWT middleware (used only by admin.js)
    │   ├── admin.js                    # Role === "Admin" guard (currently unused in routes)
    │   └── authMiddleware.js           # Duplicate JWT middleware (verifyToken, logs raw headers)
    ├── routes/                         # 12 route modules
    │   ├── authRoutes.js
    │   ├── bookRoutes.js
    │   ├── memberRoutes.js
    │   ├── borrowRoutes.js
    │   ├── fineRoutes.js
    │   ├── dashboardRoutes.js
    │   ├── reportRoutes.js
    │   ├── notificationRoutes.js
    │   ├── profileRoutes.js
    │   ├── settingsRoutes.js
    │   ├── searchRoutes.js
    │   └── activityRoutes.js
    ├── controllers/                    # 12 controllers (direct SQL queries inside controllers)
    │   ├── activityController.js
    │   ├── authController.js
    │   ├── bookController.js
    │   ├── borrowController.js
    │   ├── dashboardController.js
    │   ├── fineController.js
    │   ├── memberController.js
    │   ├── notificationController.js
    │   ├── profileController.js
    │   ├── reportController.js
    │   ├── searchController.js
    │   └── settingsController.js
    └── services/
        ├── activityService.js          # SQL wrapper for activities table
        ├── notificationService.js      # SQL wrapper for notifications table
        └── reportService.js            # Empty placeholder (0 bytes)
```

> **Note:** `server/src/uploads/` is referenced by `server.js` and `bookRoutes.js`, but the directory is not present in the repository and is not auto-created at startup.

### 2.3 Current API Endpoint Inventory

| Mount Path | Method | Endpoint | Auth Middleware | Controller |
| :--- | :--- | :--- | :--- | :--- |
| `/` | `GET` | `/` | None | Inline health text |
| `/uploads` | `GET` | `/uploads/:filename` | None | `express.static("src/uploads")` |
| `/api/auth` | `POST` | `/login`, `/register` | None (Public) | `authController` |
| `/api/books` | `GET` | `/`, `/:id` | **None** | `bookController` |
| `/api/books` | `POST`, `PUT`, `DELETE` | `/`, `/:id` | **None** | `bookController` (`multer`) |
| `/api/members` | `GET`, `POST`, `PUT`, `DELETE` | `/`, `/:id` | **None** | `memberController` |
| `/api/borrowings` | `GET`, `POST`, `PUT` | `/`, `/issue`, `/return/:id` | **None** | `borrowController` |
| `/api/fines` | `GET`, `PUT` | `/`, `/pay/:id` | **None** | `fineController` |
| `/api/dashboard` | `GET` | `/` | **None** | `dashboardController` |
| `/api/reports` | `GET` | `/` | **None** | `reportController` |
| `/api/notifications` | `GET`, `POST`, `PUT`, `DELETE` | `/`, `/:id/read`, `/read/all`, `/:id` | **None** | `notificationController` |
| `/api/search` | `GET` | `/?q=...` | **None** | `searchController` |
| `/api/activity` | `GET`, `POST`, `DELETE` | `/` | **None** | `activityController` |
| `/api/profile` | `GET`, `PUT` | `/` | `verifyToken` | `profileController` |
| `/api/settings` | `GET`, `PUT` | `/` | `verifyToken` (**no role check**) | `settingsController` |

### 2.4 Inferred Current MySQL Tables (7 Tables)

The repository currently contains **no SQL schema, migration, or seed files**. Based on all SQL queries in `server/src/`, the live database contains seven tables:

1. `users` (`id`, `full_name`, `email`, `password`, `phone`, `role`)
2. `books` (`id`, `title`, `author`, `category`, `isbn`, `quantity`, `available`, `published_year`, `image`)
3. `members` (`id`, `full_name`, `email`, `phone`, `address`, `membership_type`, `join_date`)
4. `borrowings` (`id`, `member_id`, `book_id`, `issue_date`, `due_date`, `return_date`, `status`, `fine`, `fine_paid`)
5. `settings` (`id`, `library_name`, `library_email`, `library_phone`, `library_address`, `borrow_days`, `fine_per_day`, `max_books`)
6. `activities` (`id`, `title`, `message`, `type`, `created_at`)
7. `notifications` (`id`, `title`, `message`, `type`, `is_read`, `created_at`)

*(Note: `README.md` only lists 4 tables and documents `/api/reports/books`, `/api/reports/members`, and `/api/reports/borrowings`, which do not match `reportRoutes.js`.)*

---

## 3. Verified Backend & Codebase Audit

Every issue below was verified directly in the repository source files.

### 3.1 Critical Security Vulnerabilities

| Severity | Issue | Location | Risk & Impact |
| :--- | :--- | :--- | :--- |
| **CRITICAL** | **Unauthenticated Operational APIs** | 9 of 11 non-auth routers (`bookRoutes.js`, `memberRoutes.js`, `borrowRoutes.js`, `fineRoutes.js`, `dashboardRoutes.js`, `reportRoutes.js`, `notificationRoutes.js`, `searchRoutes.js`, `activityRoutes.js`) | Any anonymous caller can read/delete members, alter inventory, issue/return books, settle fines, clear logs, or upload files. |
| **CRITICAL** | **Self-Assigned Admin Privilege Escalation** | `authController.js` (`register`, lines 77, 102) | `POST /api/auth/register` takes `role` directly from `req.body` (`role \|\| "Student"`), allowing any registrant to become `"Admin"`. |
| **CRITICAL** | **Missing Role Enforcement on Settings** | `settingsRoutes.js` (line 13) | `PUT /api/settings` uses `verifyToken` only; any authenticated `Student` can overwrite `borrow_days`, `fine_per_day`, and `max_books`. |
| **HIGH** | **Plaintext Password Comparison Fallback** | `authController.js` (lines 27–31) | Passwords not starting with `$2` fall back to raw `password === user.password` comparison. |
| **HIGH** | **Unrestricted File Uploads** | `bookRoutes.js` (lines 18–31) | Multer lacks `fileFilter` (MIME/extension allowlist), `limits.fileSize`, and magic-byte validation. Uploaded HTML/SVG/JS files are served directly from `/uploads`, enabling stored XSS. Relative path `"src/uploads/"` also breaks if launched outside `server/`. |
| **HIGH** | **Bearer Token Leakage in Server Logs** | `middleware/authMiddleware.js` (lines 4, 19) | `console.log("Authorization Header:", ...)` and decoded JWT payloads are printed to stdout on every request. |
| **MEDIUM** | **Open CORS & Missing Hardening Middleware** | `server.js` (line 13) | `app.use(cors())` permits any origin. No `helmet`, no `express-rate-limit`, no request body validation, no payload size limits. |
| **MEDIUM** | **Duplicate Auth Middleware & Control Flow Flaw** | `middleware/auth.js`, `authMiddleware.js`, `admin.js` | Three overlapping auth files exist; `admin.js` wraps `auth` with a nested callback instead of composing middleware arrays, risking double-response errors if refactored inconsistently. |
| **MEDIUM** | **Long-Lived Non-Revocable JWTs** | `authController.js` (line 46) | `7d` JWTs stored in `localStorage` with no refresh-token rotation, token revocation list, or logout endpoint. |

### 3.2 Data Integrity, Concurrency & Financial Bugs

| Severity | Issue | Location | Concrete Failure Mode |
| :--- | :--- | :--- | :--- |
| **CRITICAL** | **Non-Transactional Circulation Race Condition** | `borrowController.js` (`issueBook`, `returnBook`) | Checking `available > 0`, inserting into `borrowings`, and decrementing `books.available` run outside a SQL transaction with no `SELECT ... FOR UPDATE`. Concurrent requests can double-issue the last copy and drive `available` negative. |
| **CRITICAL** | **GET Request Mutates DB & Keeps Accruing Returned/Paid Fines** | `fineController.js` (lines 21–47) | `GET /api/fines` executes N+1 `UPDATE borrowings SET fine = ?` queries on every read and uses `DATEDIFF(CURDATE(), due_date)` without checking `status`, `return_date`, or `fine_paid`. A book returned on time continues accruing `₹5/day` indefinitely. |
| **HIGH** | **Settings Table Ignored by Business Logic** | `borrowController.js:82`, `fineController.js:32` | Loan period is hardcoded to `+7` days instead of `settings.borrow_days`; fine rate is hardcoded to `5` instead of `settings.fine_per_day`; `settings.max_books` is never enforced when issuing books. |
| **HIGH** | **Unsafe Member Deletion** | `memberController.js` (`deleteMember`) | Unlike `deleteBook` (which checks borrowing history), `deleteMember` deletes straight from `members` without checking active loans or unpaid fines, risking orphaned records or FK failures. |
| **HIGH** | **Global Non-Scoped Notifications** | `notificationService.js` | No `user_id` column exists. Calling `markAllRead` or `clearNotifications` updates or wipes notifications for every user in the system. |
| **MEDIUM** | **Unbounded Queries & Missing Validation** | `bookController.js`, `memberController.js`, `borrowController.js`, `fineController.js` | No server-side pagination, sorting allowlists, ISBN uniqueness check, positive-integer checks on `quantity`/`available`, or date-range validation. |
| **MEDIUM** | **Missing SQL Transaction Rollback & Error Handler** | `server.js`, all controllers | No centralized Express error middleware, no 404 JSON response, no graceful `SIGTERM`/`SIGINT` pool shutdown, and no `/api/health` readiness endpoint. |

### 3.3 Codebase Hygiene & Frontend-Backend Alignment Gaps

- **No Database Migrations or Seeders:** Fresh clones cannot recreate the database without reverse-engineering SQL queries.
- **Unused Server Libraries:** `pdfkit` and `exceljs` are installed in `server/package.json` while `server/src/services/reportService.js` is empty (0 bytes).
- **Empty Frontend Placeholders:** `client/src/routes/StudentRoute.jsx`, `client/src/utils/calculateFine.js`, and `client/src/utils/formatCurrency.js` are empty.
- **Duplicate Axios Clients:** Both `client/src/api/axios.js` (with 401 redirect interceptor) and `client/src/services/api.js` (without 401 redirect) coexist.
- **Hardcoded Localhost URLs:** QR codes (`BookQRModal.jsx`), image URLs (`BookTable.jsx`, `BookCard.jsx`, `BookPublic.jsx`), and Axios `baseURL` hardcode `http://localhost:5000` / `http://localhost:5173`.
- **Stale Documentation:** `README.md` omits fines, settings, profile, notifications, activity logs, QR pages, and lists nonexistent `/api/reports/*` endpoints.

---

## 4. Target Production Architecture (Modular Monolith)

A **Domain-Oriented Modular Monolith** is the right architecture for Librarium: it keeps deployment and transactional integrity simple (single MySQL 8+ database for ACID circulation), enforces strict internal boundaries, and cleanly allows extracting heavy modules (notifications, search, exports, or AI indexing) into workers later.

### 4.1 System Topology Diagram

```mermaid
flowchart TD
    Client["Web App & Public OPAC (React 19 / PWA)"] --> Edge["Reverse Proxy (Nginx / TLS / Compression)"]
    Kiosk["Self-Checkout Kiosk / QR Scanner"] --> Edge
    Edge --> API["Librarium API Server (Node.js + Express /api/v1)"]

    subgraph Core["API Middleware & Domain Modules"]
        direction TB
        MW["Helmet · CORS · Rate Limit · Request ID · Zod · Auth/RBAC · Error Handler"]
        Mods["Auth · Catalog · Inventory · Members · Circulation · Fines · Acquisitions · Spaces · Reports · Admin"]
        MW --> Mods
    end

    API --> Core
    Mods --> MySQL[("MySQL 8+ Primary (ACID + InnoDB + Full-Text)")]
    Mods --> Redis[("Redis 7 (Cache · Rate Limits · BullMQ Queues · Token Blocklist)")]
    Mods --> Storage[("Object Storage (S3 / R2 / MinIO — Covers, E-Books, Export PDFs)")]

    Redis --> Worker["Background Worker (BullMQ Jobs)"]
    Worker --> MySQL
    Worker --> Storage
    Worker --> Notify["Notification Gateways (SMTP / SMS / WhatsApp / Web Push)"]
    Mods --> Payments["Payment Gateway (Razorpay / Stripe Webhooks)"]
    Mods --> ExtAPI["Metadata Providers (OpenLibrary / Google Books ISBN API)"]
    API --> Obs["Observability (Pino JSON Logs · Prometheus · OpenTelemetry)"]
```

### 4.2 Recommended Target Folder Structure

```text
server/
├── package.json
├── Dockerfile
├── docker-compose.yml
├── src/
│   ├── server.js                       # HTTP bootstrap, graceful shutdown
│   ├── app.js                          # Express app factory (testable via Supertest)
│   ├── config/
│   │   ├── env.js                      # Zod-validated environment schema
│   │   ├── database.js                 # MySQL2 pool + withTransaction() helper
│   │   ├── redis.js                    # Redis client & BullMQ connection
│   │   ├── storage.js                  # S3 / local dev adapter
│   │   └── logger.js                   # Pino structured JSON logger
│   ├── middleware/
│   │   ├── requestId.js                # X-Request-Id correlation header
│   │   ├── security.js                 # Helmet, strict CORS, HPP, size limits
│   │   ├── rateLimiter.js              # Tiered Redis-backed rate limiters
│   │   ├── authenticate.js             # Single canonical JWT verifier
│   │   ├── authorize.js                # Permission-based RBAC guard
│   │   ├── validate.js                 # Zod body/query/params validator
│   │   ├── upload.js                   # Hardened Multer + sharp + magic bytes
│   │   └── errorHandler.js             # AppError class + centralized 404/500 handler
│   ├── db/
│   │   ├── migrations/                 # Numbered SQL / Knex / Drizzle migrations
│   │   └── seeds/                      # Roles, permissions, default branch, sample data
│   ├── modules/                        # Self-contained vertical domain slices
│   │   ├── auth/                       # { routes, controller, service, repository, schema }
│   │   ├── users/
│   │   ├── branches/
│   │   ├── catalog/                    # books, authors, publishers, categories, series, tags
│   │   ├── inventory/                  # physical book_copies, barcodes, QR, stocktake audits
│   │   ├── members/                    # patrons, tiers, digital cards, blocks, clearance
│   │   ├── circulation/                # borrowings, renewals, reservations, transfers
│   │   ├── fines/                      # fine ledger, waivers, payments, gateway webhooks
│   │   ├── acquisitions/               # vendors, budgets, POs, purchase requests, serials
│   │   ├── digital/                    # e-books, signed URLs, citations
│   │   ├── engagement/                 # reading lists, reviews, recommendations, events
│   │   ├── spaces/                     # study rooms, reading seats, equipment lending
│   │   ├── notifications/              # templates, preferences, multi-channel dispatch
│   │   ├── reports/                    # analytics SQL, async ExcelJS/PDFKit exports
│   │   ├── audit/                      # immutable append-only audit logs
│   │   ├── settings/                   # branch-overridable typed config + holidays
│   │   └── webhooks/                   # outbound signed webhooks & delivery retries
│   ├── jobs/                           # BullMQ scheduled & async workers
│   │   ├── overdueReminder.job.js
│   │   ├── fineAccrual.job.js
│   │   ├── holdExpiry.job.js
│   │   ├── exportReport.job.js
│   │   ├── emailDispatch.job.js
│   │   └── cleanupTokens.job.js
│   ├── utils/
│   │   ├── apiResponse.js              # Standard JSON envelope helpers
│   │   ├── appError.js                 # Operational HTTP error taxonomy
│   │   ├── pagination.js               # Cursor & offset pagination helpers
│   │   ├── datePolicy.js               # Holiday/weekend-aware due date & fine math
│   │   ├── csvSafe.js                  # Formula-injection sanitization for exports
│   │   └── isbn.js                     # ISBN-10/13 check-digit validation & normalization
│   └── docs/
│       └── openapi.yaml                # OpenAPI 3.1 contract served via Swagger UI
└── tests/
    ├── unit/                           # Fine math, ISBN, date policy, RBAC helpers
    ├── integration/                    # Supertest + Testcontainers MySQL 8
    └── load/                           # k6 scripts for concurrent issue/return & search
```

### 4.3 Engineering Standards & Contracts

#### Standard Response Envelope

```json
// Success (single resource or action)
{
  "success": true,
  "data": { "id": "b_01HZX...", "title": "Clean Architecture" },
  "meta": { "requestId": "req_8f21a9", "timestamp": "2026-12-17T17:14:36Z" }
}

// Success (paginated list)
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 412,
    "totalPages": 21,
    "sort": "created_at:desc",
    "requestId": "req_8f21a9"
  }
}

// Error
{
  "success": false,
  "error": {
    "code": "BOOK_COPY_UNAVAILABLE",
    "message": "No available copies remain for the requested title at this branch.",
    "details": [{ "field": "copy_id", "reason": "status is ISSUED" }]
  },
  "meta": { "requestId": "req_8f21a9" }
}
```

#### Role & Permission Matrix (RBAC)

Replace hardcoded `role === "Admin"` string checks with granular `resource:action` permissions mapped to six roles:

| Capability | `SUPER_ADMIN` | `LIBRARIAN` | `ASSISTANT` | `FACULTY` | `STUDENT` | `PUBLIC` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Public OPAC & `/book/:id` | Read | Read | Read | Read | Read | Read |
| Manage Catalog & Copies | Full | Full | Create/Edit | — | — | — |
| Delete / Write-Off Copies | Full | Approve | — | — | — | — |
| Manage Members & Tiers | Full | Full | Read/Register | — | Own | — |
| Issue / Return / Renew Desk | Full | Full | Full | — | Self-Renew | — |
| Place Holds / Purchase Req | Full | Full | Read | Create/Own | Create/Own | — |
| Collect Fine Payments | Full | Full | Collect | Pay Own | Pay Own | — |
| Waive Fines | Full | Up to Cap | — | — | — | — |
| Acquisitions & Budgets | Full | Full | Receive | Suggest | Suggest | — |
| Inventory Stocktake | Full | Full | Scan | — | — | — |
| Reports & Exports | Full | Branch | Circulation | Own History | Own History | — |
| Settings, Holidays & Roles | Full | Branch Hours | — | — | — | — |
| Audit Logs & Webhooks | Read | Branch Read | — | — | — | — |

---

## 5. Normalized Production Database Schema (MySQL 8+)

### 5.1 Core Entity-Relationship Diagram

```mermaid
erDiagram
    BRANCHES ||--o{ BOOK_COPIES : "houses"
    BRANCHES ||--o{ MEMBERS : "home_branch"
    BRANCHES ||--o{ HOLIDAYS : "observes"
    BOOKS ||--o{ BOOK_COPIES : "has_physical_copies"
    BOOKS ||--o{ BOOK_AUTHORS : "written_by"
    AUTHORS ||--o{ BOOK_AUTHORS : "authored"
    CATEGORIES ||--o{ BOOKS : "classifies"
    PUBLISHERS ||--o{ BOOKS : "publishes"
    BOOKS ||--o{ DIGITAL_ASSETS : "attaches"
    BOOKS ||--o{ RESERVATIONS : "queued_for"
    BOOKS ||--o{ BOOK_REVIEWS : "reviewed_in"

    USERS ||--o{ REFRESH_TOKENS : "owns"
    USERS ||--o| MEMBERS : "links_patron"
    USERS ||--o{ USER_ROLES : "assigned"
    ROLES ||--o{ USER_ROLES : "granted"
    ROLES ||--o{ ROLE_PERMISSIONS : "defines"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "included_in"

    MEMBERSHIP_TIERS ||--o{ MEMBERS : "governs"
    MEMBERS ||--o{ MEMBER_CARDS : "issued"
    MEMBERS ||--o{ BORROWINGS : "borrows"
    BOOK_COPIES ||--o{ BORROWINGS : "circulated_in"
    MEMBERS ||--o{ RESERVATIONS : "places"

    BORROWINGS ||--o{ FINES : "generates"
    MEMBERS ||--o{ FINES : "owes"
    FINES ||--o{ PAYMENT_ALLOCATIONS : "settled_by"
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : "allocates"

    VENDORS ||--o{ PURCHASE_ORDERS : "supplies"
    PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_ITEMS : "contains"
    BOOKS ||--o{ PURCHASE_ORDER_ITEMS : "orders"

    INVENTORY_AUDITS ||--o{ INVENTORY_AUDIT_SCANS : "records"
    BOOK_COPIES ||--o{ INVENTORY_AUDIT_SCANS : "scanned_in"
```

### 5.2 Key Architectural Upgrade: `books` vs `book_copies`

The current schema stores `quantity` and `available` on `books`, which cannot track barcodes, shelf locations, physical condition, lost copies, or multi-branch stock. Splitting into **bibliographic work (`books`)** + **physical item (`book_copies`)** unlocks barcodes, QR codes per copy, condition tracking, stocktakes, inter-branch transfers, and accurate damaged/lost fine attribution.

### 5.3 Representative Production DDL (MySQL 8.0 InnoDB, `utf8mb4`)

```sql
-- 1. Identity & Access Control
CREATE TABLE users (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id       CHAR(26) NOT NULL UNIQUE,           -- ULID exposed in APIs
  full_name       VARCHAR(150) NOT NULL,
  email           VARCHAR(190) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,              -- bcrypt (cost 12) or argon2id
  phone           VARCHAR(30) NULL,
  mfa_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_secret_enc  VARBINARY(255) NULL,                -- AES-256-GCM encrypted TOTP seed
  email_verified_at DATETIME NULL,
  status          ENUM('ACTIVE','LOCKED','DISABLED') NOT NULL DEFAULT 'ACTIVE',
  failed_logins   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until    DATETIME NULL,
  last_login_at   DATETIME NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE refresh_tokens (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id         BIGINT UNSIGNED NOT NULL,
  token_hash      CHAR(64) NOT NULL UNIQUE,           -- SHA-256 hash of opaque token
  family_id       CHAR(26) NOT NULL,                  -- Replay-detection token family
  user_agent      VARCHAR(255) NULL,
  ip_address      VARBINARY(16) NULL,
  expires_at      DATETIME NOT NULL,
  revoked_at      DATETIME NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_rt_user (user_id),
  INDEX idx_rt_family (family_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 2. Branches, Locations & Catalog
CREATE TABLE branches (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code            VARCHAR(20) NOT NULL UNIQUE,        -- e.g. MAIN, ENG, SCI
  name            VARCHAR(150) NOT NULL,
  email           VARCHAR(190) NULL,
  phone           VARCHAR(30) NULL,
  address         TEXT NULL,
  timezone        VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE books (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id       CHAR(26) NOT NULL UNIQUE,
  isbn_10         CHAR(10) NULL,
  isbn_13         CHAR(13) NULL UNIQUE,
  title           VARCHAR(300) NOT NULL,
  subtitle        VARCHAR(300) NULL,
  edition         VARCHAR(50) NULL,
  language        VARCHAR(50) NOT NULL DEFAULT 'en',
  published_year  SMALLINT UNSIGNED NULL,
  page_count      SMALLINT UNSIGNED NULL,
  call_number     VARCHAR(64) NULL,                   -- Dewey / LCC classification
  format          ENUM('HARDCOVER','PAPERBACK','REFERENCE','PERIODICAL','EBOOK','AV') NOT NULL DEFAULT 'PAPERBACK',
  category_id     BIGINT UNSIGNED NULL,
  publisher_id    BIGINT UNSIGNED NULL,
  description     TEXT NULL,
  cover_key       VARCHAR(255) NULL,                  -- S3/R2 object key
  replacement_cost_paise INT UNSIGNED NOT NULL DEFAULT 0,
  is_reference_only BOOLEAN NOT NULL DEFAULT FALSE,   -- In-library use only
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME NULL,                      -- Soft delete
  FULLTEXT KEY ft_books_search (title, subtitle, description),
  INDEX idx_books_call (call_number),
  INDEX idx_books_category (category_id)
) ENGINE=InnoDB;

CREATE TABLE book_copies (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  book_id         BIGINT UNSIGNED NOT NULL,
  branch_id       BIGINT UNSIGNED NOT NULL,
  barcode         VARCHAR(64) NOT NULL UNIQUE,        -- Accession number / EAN-13 / QR ID
  shelf_location  VARCHAR(80) NULL,                   -- e.g. Aisle-04 / Rack-B / Shelf-2
  acquisition_cost_paise INT UNSIGNED NOT NULL DEFAULT 0,
  acquired_at     DATE NULL,
  condition_grade ENUM('NEW','GOOD','FAIR','DAMAGED','LOST','WITHDRAWN') NOT NULL DEFAULT 'GOOD',
  status          ENUM('AVAILABLE','ISSUED','RESERVED','IN_TRANSIT','MAINTENANCE','LOST','WITHDRAWN') NOT NULL DEFAULT 'AVAILABLE',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_copy_book_branch_status (book_id, branch_id, status),
  FOREIGN KEY (book_id) REFERENCES books(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- 3. Membership Tiers & Patrons
CREATE TABLE membership_tiers (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code                VARCHAR(30) NOT NULL UNIQUE,    -- STUDENT, FACULTY, ALUMNI, PUBLIC
  name                VARCHAR(80) NOT NULL,
  max_active_loans    TINYINT UNSIGNED NOT NULL DEFAULT 3,
  max_reservations    TINYINT UNSIGNED NOT NULL DEFAULT 3,
  loan_days           SMALLINT UNSIGNED NOT NULL DEFAULT 14,
  max_renewals        TINYINT UNSIGNED NOT NULL DEFAULT 2,
  grace_days          TINYINT UNSIGNED NOT NULL DEFAULT 0,
  fine_per_day_paise  INT UNSIGNED NOT NULL DEFAULT 500,   -- ₹5.00 stored in integer paise!
  max_fine_cap_paise  INT UNSIGNED NOT NULL DEFAULT 50000, -- ₹500.00 cap per item
  annual_fee_paise    INT UNSIGNED NOT NULL DEFAULT 0,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE members (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id       CHAR(26) NOT NULL UNIQUE,
  member_code     VARCHAR(32) NOT NULL UNIQUE,        -- e.g. LIB-2026-00042
  user_id         BIGINT UNSIGNED NULL UNIQUE,        -- Optional self-service login link
  home_branch_id  BIGINT UNSIGNED NOT NULL,
  tier_id         BIGINT UNSIGNED NOT NULL,
  full_name       VARCHAR(150) NOT NULL,
  email           VARCHAR(190) NOT NULL UNIQUE,
  phone           VARCHAR(30) NULL,
  department      VARCHAR(100) NULL,
  address         TEXT NULL,
  join_date       DATE NOT NULL,
  expiry_date     DATE NULL,
  status          ENUM('ACTIVE','SUSPENDED','EXPIRED','ALUMNI','CLEARED') NOT NULL DEFAULT 'ACTIVE',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME NULL,
  FOREIGN KEY (home_branch_id) REFERENCES branches(id),
  FOREIGN KEY (tier_id) REFERENCES membership_tiers(id)
) ENGINE=InnoDB;

-- 4. Circulation, Holds & Transfers
CREATE TABLE borrowings (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  member_id           BIGINT UNSIGNED NOT NULL,
  book_id             BIGINT UNSIGNED NOT NULL,
  copy_id             BIGINT UNSIGNED NOT NULL,
  branch_id           BIGINT UNSIGNED NOT NULL,
  issued_by_user_id   BIGINT UNSIGNED NOT NULL,
  returned_by_user_id BIGINT UNSIGNED NULL,
  issue_date          DATETIME NOT NULL,
  due_date            DATE NOT NULL,
  return_date         DATETIME NULL,
  renewal_count       TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status              ENUM('ISSUED','OVERDUE','RETURNED','LOST','CLAIMED_RETURNED') NOT NULL DEFAULT 'ISSUED',
  return_condition    ENUM('NEW','GOOD','FAIR','DAMAGED','LOST') NULL,
  fine_rate_snapshot_paise INT UNSIGNED NOT NULL,     -- Frozen policy at issue time
  notes               VARCHAR(500) NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_borrow_member_status (member_id, status),
  INDEX idx_borrow_due_status (status, due_date),
  INDEX idx_borrow_copy (copy_id),
  FOREIGN KEY (member_id) REFERENCES members(id),
  FOREIGN KEY (book_id) REFERENCES books(id),
  FOREIGN KEY (copy_id) REFERENCES book_copies(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (issued_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE reservations (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  book_id           BIGINT UNSIGNED NOT NULL,
  member_id         BIGINT UNSIGNED NOT NULL,
  pickup_branch_id  BIGINT UNSIGNED NOT NULL,
  assigned_copy_id  BIGINT UNSIGNED NULL,
  queue_position    INT UNSIGNED NOT NULL,
  status            ENUM('QUEUED','READY','FULFILLED','EXPIRED','CANCELLED') NOT NULL DEFAULT 'QUEUED',
  ready_at          DATETIME NULL,
  expires_at        DATETIME NULL,                    -- Pickup deadline (e.g. 48 hours)
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_res_book_status (book_id, status, queue_position),
  FOREIGN KEY (book_id) REFERENCES books(id),
  FOREIGN KEY (member_id) REFERENCES members(id),
  FOREIGN KEY (pickup_branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- 5. Decoupled Financial Ledger (Integer Paise — Zero Floating-Point Errors)
CREATE TABLE fines (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  member_id           BIGINT UNSIGNED NOT NULL,
  borrowing_id        BIGINT UNSIGNED NULL,
  fine_type           ENUM('LATE_RETURN','DAMAGE','LOST_ITEM','MEMBERSHIP_FEE','CARD_REISSUE','MANUAL') NOT NULL,
  assessed_paise      INT UNSIGNED NOT NULL,
  paid_paise          INT UNSIGNED NOT NULL DEFAULT 0,
  waived_paise        INT UNSIGNED NOT NULL DEFAULT 0,
  late_days           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  status              ENUM('PENDING','PARTIAL','PAID','WAIVED') NOT NULL DEFAULT 'PENDING',
  waived_by_user_id   BIGINT UNSIGNED NULL,
  waiver_reason       VARCHAR(255) NULL,
  finalized_at        DATETIME NULL,                  -- Frozen once returned/paid/waived
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_fines_member_status (member_id, status),
  FOREIGN KEY (member_id) REFERENCES members(id),
  FOREIGN KEY (borrowing_id) REFERENCES borrowings(id)
) ENGINE=InnoDB;

CREATE TABLE payments (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  receipt_no          VARCHAR(40) NOT NULL UNIQUE,    -- e.g. RCP-2026-000189
  member_id           BIGINT UNSIGNED NOT NULL,
  amount_paise        INT UNSIGNED NOT NULL,
  currency            CHAR(3) NOT NULL DEFAULT 'INR',
  method              ENUM('CASH','UPI','CARD','BANK_TRANSFER','ONLINE_GATEWAY') NOT NULL,
  gateway_name        VARCHAR(40) NULL,               -- RAZORPAY, STRIPE
  gateway_order_id    VARCHAR(100) NULL,
  gateway_payment_id  VARCHAR(100) NULL UNIQUE,
  status              ENUM('INITIATED','SUCCEEDED','FAILED','REFUNDED') NOT NULL DEFAULT 'SUCCEEDED',
  collected_by_user_id BIGINT UNSIGNED NULL,
  paid_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id)
) ENGINE=InnoDB;

CREATE TABLE payment_allocations (
  payment_id          BIGINT UNSIGNED NOT NULL,
  fine_id             BIGINT UNSIGNED NOT NULL,
  allocated_paise     INT UNSIGNED NOT NULL,
  PRIMARY KEY (payment_id, fine_id),
  FOREIGN KEY (payment_id) REFERENCES payments(id),
  FOREIGN KEY (fine_id) REFERENCES fines(id)
) ENGINE=InnoDB;

-- 6. Immutable Audit Log & Holidays
CREATE TABLE audit_logs (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_user_id   BIGINT UNSIGNED NULL,
  actor_role      VARCHAR(40) NULL,
  action          VARCHAR(80) NOT NULL,               -- e.g. BOOK_CREATED, FINE_WAIVED, SETTINGS_UPDATED
  entity_type     VARCHAR(50) NOT NULL,               -- books, members, borrowings, fines, settings
  entity_id       VARCHAR(64) NOT NULL,
  before_json     JSON NULL,
  after_json      JSON NULL,
  ip_address      VARBINARY(16) NULL,
  request_id      VARCHAR(64) NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_entity (entity_type, entity_id),
  INDEX idx_audit_actor (actor_user_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE holidays (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id       BIGINT UNSIGNED NULL,               -- NULL = applies to all branches
  holiday_date    DATE NOT NULL,
  name            VARCHAR(120) NOT NULL,
  UNIQUE KEY uq_branch_date (branch_id, holiday_date)
) ENGINE=InnoDB;
```

### 5.4 Additional Feature Tables (Schema Extension Checklist)

| Domain | Tables to Add | Purpose |
| :--- | :--- | :--- |
| **Access & Auth** | `roles`, `permissions`, `user_roles`, `role_permissions`, `password_reset_tokens`, `email_verification_tokens`, `api_keys` | Dynamic RBAC, account recovery, kiosk API keys |
| **Catalog Depth** | `authors`, `book_authors`, `publishers`, `categories` (nested `parent_id`), `series`, `tags`, `book_tags`, `shelves_locations`, `ebooks_assets` | Normalized multi-author metadata, taxonomy trees, digital resources |
| **Patron Lifecycle** | `member_cards`, `member_blocks`, `clearance_certificates` | Printable QR library cards, suspensions, university "No Dues" certificates |
| **Circulation Extras** | `renewal_requests`, `interlibrary_transfers`, `circulation_rules_matrix` | Loan policy overrides by `(tier_id, material_format)` |
| **Acquisitions & Serials** | `vendors`, `budgets`, `purchase_orders`, `purchase_order_items`, `acquisition_requests`, `acquisition_votes`, `serial_subscriptions`, `serial_issues`, `weeding_records` | Full procurement-to-shelf lifecycle, patron suggestions, magazines/journals |
| **Engagement & OPAC** | `reading_lists`, `reading_list_items`, `book_reviews`, `wishlist_items`, `saved_searches` | Course reserves, moderated ratings, personalized alerts |
| **Spaces, Gear & Events** | `study_spaces`, `space_bookings`, `equipment_items`, `equipment_loans`, `library_events`, `event_registrations`, `lost_and_found` | Seat/room booking, AV/laptop lending, workshops, desk log |
| **Inventory & Comms** | `inventory_audits`, `inventory_audit_scans`, `notifications` (`user_id`-scoped), `notification_preferences`, `notification_templates`, `announcements` | Stocktake audits, multi-channel templated alerts |
| **Platform & Ops** | `settings` (typed key-value with `branch_id` override), `export_jobs`, `saved_reports`, `webhooks`, `webhook_deliveries`, `scheduled_jobs_log`, `consent_records` | Async PDF/Excel exports, event webhooks, DPDP/GDPR compliance |

---

## 6. Comprehensive Feature Expansion Catalog

Organized into 14 operational domains (plus optional AI extensions) so features can be delivered incrementally without architectural rework.

### 6.1 Identity, Security & Access Control
1. Short-lived JWT Access Tokens (`15m`) + rotating `HttpOnly`/`Secure`/`SameSite=Lax` Refresh Tokens with token-family replay detection.
2. Active session management dashboard (view devices/IPs, revoke single or all sessions).
3. TOTP Multi-Factor Authentication (`MFA`) with recovery backup codes for `SUPER_ADMIN` and `LIBRARIAN`.
4. Campus / Enterprise SSO (OAuth2 / OpenID Connect — Google Workspace, Microsoft Entra ID, Keycloak).
5. Email verification, forgot/reset password flow with expiring single-use hashed tokens.
6. Brute-force account lockout (`failed_logins`, exponential backoff) + Redis rate limiting per IP & user.
7. Granular `resource:action` RBAC with branch-scoped data visibility.
8. Scoped API keys for barcode kiosk stations and external campus portals.
9. Forced password change on first login and password policy enforcement.

### 6.2 Bibliographic Catalog & Discovery
10. Normalized `books` (work) vs `book_copies` (physical accessioned item) model.
11. ISBN-10 / ISBN-13 validation, normalization, and auto-fetch metadata from OpenLibrary / Google Books APIs.
12. MARC21 and Dublin Core import/export for interoperability with Koha / institutional archives.
13. Multi-author (with roles: Author, Editor, Translator, Illustrator), publisher, edition, series, and hierarchical categories/tags.
14. Dewey Decimal / Library of Congress (LCC) call number indexing and automated shelf-location mapping.
15. Bulk CSV/Excel catalog import with preview, dry-run validation, duplicate ISBN detection, and row-level error reports.
16. Batch QR code & EAN-13 barcode label sheet PDF generator (spine labels & front-cover plates).
17. Cover image optimization pipeline (`sharp` → WebP thumbnails + CDN/S3 caching).
18. Public unauthenticated **OPAC** (Online Public Access Catalog) with faceted filtering (branch, category, format, language, year, availability) and SEO-friendly book pages (`/book/:publicId`).
19. Typo-tolerant search (MySQL `FULLTEXT` + optional Meilisearch/Typesense sync for large catalogs > 50k volumes).
20. Citation exporter on every book page (`BibTeX`, `RIS`, `APA`, `MLA`, `Chicago`).
21. Related editions, linked volumes, and reference-only (`in-library use`) restrictions.

### 6.3 Patron & Membership Lifecycle
22. Dynamic `membership_tiers` (Student, Faculty, Research Scholar, Alumni, Public, Staff) controlling borrow limits, loan days, renewals, grace days, and fine caps.
23. Digital & printable QR Library ID Card generation (PDF card with barcode, photo, validity date, card reissue tracking).
24. Bulk patron onboarding via CSV/Excel (e.g., yearly student cohort upload by department).
25. Automated expiry lifecycle (pre-expiry notice T-30/T-7, automatic transition to `EXPIRED`, alumni conversion).
26. Member suspension / borrowing block rules (unpaid fines exceeding threshold, overdue count threshold, manual admin block).
27. Automated **"No Dues / Clearance Certificate"** PDF with QR verification code (essential for universities & institutions before graduation/exit).
28. Household / faculty-department grouping and proxy pickup authorization.
29. Patron self-service portal (`My Loans`, `My Holds`, `My Fines`, `Reading History`, `Renew Online`, `Purchase Requests`).
30. Privacy mode (GDPR/DPDP): patrons can export personal data or opt out of retaining completed reading history after return.

### 6.4 Advanced Circulation Engine
31. Atomic scan-to-issue and scan-to-return rapid desk mode (keyboard-wedge barcode / camera QR input).
32. Configurable **Circulation Rules Matrix** (`membership_tier × material_format × branch`).
33. **Holiday- & Weekend-Aware Due Dates** (auto-shifts due dates falling on Sundays/library holidays to the next open day).
34. Online & staff-assisted **Renewals** with automatic checks (max renewals, pending waitlist holds, unpaid fine blocks).
35. **Hold / Reservation Waitlist Queue** with FIFO ordering, automatic copy assignment upon return, pickup-shelf notification, and 48-hour expiry auto-promotion to the next patron.
36. **Recall Notices** (shortens due date on high-demand or course-reserve items with fair notice window).
37. **Lost & Damaged Item Workflow** (condition grading on return, automatic assessment of repair/replacement fee, status transition).
38. **"Claimed Returned"** dispute state for patron inquiries with staff resolution notes.
39. Batch check-in (book-drop chute processing) and batch check-out (faculty classroom sets).
40. **Short-Term / Overnight Course Reserve Loans** (hourly or 24-hour due windows).
41. Offline-tolerant circulation desk queue (IndexedDB sync for temporary internet outages).

### 6.5 Fines, Billing & Financial Ledger
42. Decoupled integer-paise financial ledger (`fines`, `payments`, `payment_allocations`) preventing rounding errors and preserving audit history.
43. Multi-category charges: Late Return, Damage, Lost Item Replacement, Membership Fee, Card Reissue, Manual Adjustment.
44. Policy-snapshot & freeze semantics: fine rate is locked at issue time; accrued fine freezes on return/waiver/payment (fixes the current `GET /api/fines` bug).
45. Grace period, library-holiday exclusion, and maximum fine cap per item (never exceed book replacement cost unless configured).
46. **Partial payments** and multi-fine consolidated checkout.
47. **Waiver & Adjustment Workflow** with mandatory reason code, role-based approval ceiling (e.g., Librarian up to `₹500`, Super Admin above).
48. **Online Payment Integration** (Razorpay / UPI / Stripe) with signed webhook verification and idempotency keys.
49. Server-side **PDF Payment Receipt** generation with sequential receipt numbers (`RCP-YYYY-XXXXXX`), branch details, and QR verification link.
50. **Daily Cash-Register & Shift Reconciliation Report** grouped by cashier, payment method (`CASH`/`UPI`/`CARD`/`ONLINE`), and refunds.
51. Automated GST/tax-ready fee summary export for institutional accounting.

### 6.6 Acquisitions, Vendors & Serials Management
52. Patron **"Suggest a Book" Acquisition Portal** with peer upvoting, librarian review statuses (`SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `ORDERED`, `RECEIVED`, `DECLINED`), and requester notification on arrival.
53. Vendor / Publisher supplier directory with contact details, lead time, and discount terms.
54. Annual **Budget & Fund Code Tracking** by department/category (allocated, encumbered by open POs, spent, remaining).
55. **Purchase Order (PO)** workflow (`DRAFT → APPROVED → SENT → PARTIALLY_RECEIVED → RECEIVED → CLOSED`), downloadable PO PDF.
56. **Goods Receipt Note (GRN)** flow that auto-generates `book_copies` barcodes and accession numbers on delivery.
57. **Serials / Periodicals Management** for magazines, newspapers, and academic journals (subscription renewal tracking, expected issue schedule, missing-issue claims, binding volumes).
58. **Weeding & Write-Off Workflow** for obsolete, damaged, or unreturned books with disposal reason and archival audit trail.

### 6.7 Multi-Branch & Inter-Library Operations
59. Full multi-branch / multi-campus library support with per-branch operating hours, holidays, and policy overrides.
60. Cross-branch catalog visibility (see copy availability per branch in real time).
61. **Inter-Branch Transfer Requests** (`REQUESTED → DISPATCHED → IN_TRANSIT → RECEIVED`), allowing patrons to pick up books from their nearest branch.
62. Inter-Library Loan (`ILL`) external partner lending tracker.

### 6.8 Digital Library & E-Resources
63. Secure PDF / EPUB / audio attachment hosting via S3/R2 **short-lived signed URLs** (never public static links).
64. Concurrent digital license/seat enforcement for licensed e-books.
65. Curated external database links (IEEE, JSTOR, NPTEL, institutional repositories) with click analytics.
66. Built-in browser reader metadata (page bookmarks, reading progress sync).

### 6.9 Patron Engagement, Study Spaces & Events
67. Curated **Reading Lists & Faculty Course Reserves** (shareable by department/semester).
68. Moderated star ratings and text reviews per book.
69. **Reading Challenges / Personalized Recommendations** based on loan history & category affinity.
70. Saved searches with "New Arrival in Category" email alerts.
71. **Study Room / Reading Desk Seat Booking** with hourly slots, capacity rules, QR check-in, and auto-release for no-shows.
72. **Equipment / AV Lending** (laptops, chargers, calculators, projectors, study kits) using the same atomic circulation engine.
73. **Library Events & Workshops** (author talks, orientations, book clubs) with RSVP capacity, waitlist, and attendance check-in.
74. **Lost & Found Log** at the circulation desk.
75. Institutional **Announcements / Notices Banner** (exam-week hours, closures, book fairs) with scheduling and branch targeting.

### 6.10 Inventory Stocktake / Physical Audits
76. Create shelf-audit sessions scoped by branch, aisle, shelf range, or category.
77. Mobile barcode / QR continuous scanning mode logging timestamp & auditor.
78. Automatic **Discrepancy Reconciliation Report**: Found On Shelf, Misplaced (wrong shelf), Missing (unaccounted), Unexpectedly Present (marked `LOST`/`ISSUED` in DB).

### 6.11 Communications & Automation Engine (BullMQ + Cron)
79. Scheduled **Due-Date Reminders** (`T-3`, `T-1`, `T+0`).
80. Escalating **Overdue Notices** (`T+1`, `T+7`, `T+14`, final recall notice).
81. Event-triggered messages: Welcome Email, Hold Ready, Hold Expiring, Loan Receipt, Return Receipt, Fine Assessed, Payment Receipt, Waiver Notice, Membership Expiry, Acquisition Available.
82. Multi-channel adapters: **In-App** (user-scoped), **Email (SMTP/Resend/SES)**, **SMS**, **WhatsApp Business API**, and **Web Push**.
83. Admin-editable Handlebars/Mustache notification templates, per-user channel preferences, quiet hours, retry backoff, and bounce/failure logs.

### 6.12 Analytics, Reporting & Server-Side Exports
84. **Async Server-Side Exports** using `exceljs` (multi-sheet styled workbooks with formula-injection protection) and `pdfkit` (institutional letterhead, headers, footers, page numbers), stored temporarily in S3/signed download URLs.
85. **Scheduled Executive Reports** auto-emailed weekly/monthly to leadership.
86. **Collection Turnover & Utilization Report** (loans per copy, hot titles needing extra copies).
87. **Dead-Stock / Zero-Circulation Report** (books untouched in 12/24/36 months — supports weeding decisions).
88. **Peak-Hour & Day-of-Week Staffing Heatmap** (optimizes front-desk scheduling).
89. **Patron Cohort & Department Activity Analytics** (active borrowers vs dormant accounts).
90. **Financial Variance Report** (assessed vs collected vs waived vs overdue receivables aging: 0–30 / 31–60 / 61–90 / 90+ days).
91. **Acquisition ROI & Budget Burn Report** (cost per circulation by vendor/category).
92. **Custom Report Builder** with saved filter presets and CSV/JSON/Excel/PDF output.

### 6.13 Platform Engineering, Interoperability & Compliance
93. **OpenAPI 3.1** specification + auto-generated interactive **Swagger UI** (`/api/v1/docs`).
94. Outbound **Webhooks** with HMAC-SHA256 signatures, exponential retry backoff, and delivery logs (`borrowing.issued`, `borrowing.overdue`, `fine.paid`, `hold.ready`, `member.created`).
95. **SIP2 / Kiosk Protocol Adapter** for hardware self-checkout machines and security gates.
96. **Z39.50 / OAI-PMH** endpoint roadmap for university/inter-library harvesting.
97. **Health & Observability:** `/api/v1/health/live`, `/api/v1/health/ready` (DB + Redis checks), `pino` structured JSON logs, Prometheus `/metrics`, OpenTelemetry tracing.
98. **Automated Encrypted Backups** (`mysqldump` → gzip → AES-256 → off-site S3) with scheduled restore verification.
99. **DPDP / GDPR Tooling:** data subject export JSON, retention policies, and anonymization script on account deletion.
100. **Optional AI-Assisted Roadmap** *(explicitly gated as Phase 4+)*: semantic vector search (embeddings), cover/spine OCR ISBN ingestion, automated Dewey/subject classification suggestions, overdue-risk prediction, demand-based acquisition forecasting, and grounded librarian policy assistant.

---

## 7. Target REST API v1 Specification

All routes are versioned under `/api/v1`. Public endpoints are marked `[Public]`; all others require a valid Bearer JWT and listed permissions.

### 7.1 Auth, Users & Sessions
| Method | Endpoint | Auth / Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | `[Public]` + strict rate limit | Email/password (+ optional TOTP) login; sets `HttpOnly` refresh cookie |
| `POST` | `/auth/register` | `[Public]` or Admin-only | Self-registers **strictly** as `STUDENT`/`PUBLIC` (ignores client `role`) |
| `POST` | `/auth/refresh` | Refresh Cookie | Rotates refresh token; detects replay attacks |
| `POST` | `/auth/logout` / `/logout-all` | Authenticated | Revokes current or all refresh-token families |
| `POST` | `/auth/forgot-password` / `/reset-password` | `[Public]` | Hashed single-use password reset flow |
| `POST` | `/auth/mfa/setup` / `/mfa/verify` | Authenticated | TOTP enrollment & verification |
| `GET` | `/auth/sessions` / `DELETE /auth/sessions/:id` | Authenticated | Manage active devices |
| `GET/PATCH` | `/profile` | Authenticated | View/update self profile, notification prefs |
| `POST` | `/profile/privacy/export` | Authenticated | Download personal data JSON |
| `GET/POST/PATCH` | `/admin/users`, `/admin/roles` | `SUPER_ADMIN` | Staff management & RBAC assignments |

### 7.2 Catalog, Physical Inventory & Public OPAC
| Method | Endpoint | Auth / Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/opac/books` / `/opac/books/:publicId` | `[Public]` | Public catalog search, branch availability, QR landing data |
| `GET` | `/opac/books/:publicId/citation?format=bibtex` | `[Public]` | Citation export (`bibtex`, `ris`, `apa`, `mla`, `chicago`) |
| `GET` | `/books` | `catalog:read` | Paginated, filtered, full-text searchable catalog |
| `POST` | `/books` | `catalog:create` | Create bibliographic record + optional cover upload |
| `PATCH/DELETE` | `/books/:id` | `catalog:update` / `delete` | Update or soft-delete catalog work |
| `GET` | `/books/isbn-lookup/:isbn` | `catalog:create` | Auto-fetch metadata from OpenLibrary / Google Books |
| `POST` | `/books/import` (`?dryRun=true`) | `catalog:import` | Bulk CSV/Excel import with validation report |
| `GET/POST/PATCH` | `/books/:id/copies`, `/copies/:copyId` | `inventory:*` | Manage physical barcoded copies, condition, shelf |
| `GET` | `/copies/barcode/:barcode` | `circulation:read` | Instant scanner lookup |
| `POST` | `/copies/labels/pdf` | `inventory:read` | Generate batch QR/EAN-13 spine-label PDF |
| `GET/POST/PATCH` | `/authors`, `/publishers`, `/categories`, `/tags`, `/series` | `catalog:*` | Normalized authority metadata CRUD |

### 7.3 Branches, Members & Circulation
| Method | Endpoint | Auth / Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET/POST/PATCH` | `/branches`, `/membership-tiers`, `/holidays` | `settings:*` | Multi-branch setup, tier policies, closed days |
| `GET/POST/PATCH/DELETE` | `/members`, `/members/:id` | `members:*` | Patron CRUD (blocks delete if active loans/unpaid fines) |
| `POST` | `/members/import` | `members:import` | Bulk student/patron cohort onboarding |
| `GET` | `/members/:id/card/pdf` | `members:read` | Printable QR library ID card |
| `GET` | `/members/:id/clearance/pdf` | `members:clearance` | Verifiable "No Dues" certificate |
| `POST/DELETE` | `/members/:id/blocks` | `members:block` | Suspend or reinstate borrowing privileges |
| `GET` | `/borrowings` | `circulation:read` | Paginated circulation ledger (status, branch, date range) |
| `POST` | `/borrowings/issue` | `circulation:issue` | Atomic transactional checkout by `copy_barcode` + `member_code` |
| `POST` | `/borrowings/:id/return` | `circulation:return` | Atomic return, condition grading, fine freeze, hold promotion |
| `POST` | `/borrowings/:id/renew` | `circulation:renew` / Own | Policy-checked renewal |
| `POST` | `/borrowings/:id/mark-lost` | `circulation:manage` | Transition to `LOST` + replacement fine assessment |
| `GET/POST/DELETE` | `/reservations` | `reservations:*` | Waitlist holds queue, cancel, fulfill |
| `GET/POST/PATCH` | `/transfers` | `transfers:*` | Inter-branch copy transfer lifecycle |

### 7.4 Fines, Acquisitions, Spaces, Audits & System
| Method | Endpoint | Auth / Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/fines` | `fines:read` / Own | Read-only fine ledger (no DB mutations on GET) |
| `POST` | `/fines/:id/waive` | `fines:waive` | Reason-coded waiver with approval cap check |
| `POST` | `/payments` | `fines:collect` | Record offline cash/UPI/card payment + receipt |
| `POST` | `/payments/online/order` | Authenticated (Own) | Create Razorpay/Stripe checkout order |
| `POST` | `/webhooks/payments/:provider` | `[Signed Webhook]` | Verified idempotent payment confirmation |
| `GET` | `/payments/:id/receipt/pdf` | `fines:read` / Own | Download official PDF receipt |
| `GET/POST/PATCH` | `/vendors`, `/budgets`, `/purchase-orders`, `/acquisition-requests` | `acquisitions:*` | Full procurement & patron suggestion workflow |
| `POST` | `/purchase-orders/:id/receive` | `acquisitions:receive` | Goods receipt note → auto-creates `book_copies` |
| `GET/POST/PATCH` | `/serials`, `/serials/:id/issues` | `acquisitions:*` | Periodical & journal issue tracking |
| `GET/POST` | `/books/:id/assets`, `/assets/:id/signed-url` | Authenticated | E-book/digital asset access via signed URLs |
| `GET/POST/PATCH` | `/reading-lists`, `/books/:id/reviews`, `/events`, `/spaces`, `/space-bookings` | Mixed | OPAC engagement, rooms/desks, workshops |
| `GET/POST` | `/inventory-audits`, `/inventory-audits/:id/scan`, `/:id/report` | `inventory:audit` | Physical shelf stocktake & discrepancy report |
| `GET/PATCH/DELETE` | `/notifications`, `/announcements`, `/activity` | Scoped Auth | User-scoped alerts & immutable audit feed |
| `GET` | `/dashboard/summary`, `/reports/analytics/*` | `reports:read` | Cached KPIs, turnover, dead-stock, heatmaps, aging |
| `POST/GET` | `/reports/exports`, `/reports/exports/:jobId` | `reports:export` | Async server-side `exceljs`/`pdfkit` generation |
| `GET/PUT` | `/settings` | `settings:read` / `write` | Typed branch-overridable configuration |
| `GET/POST/DELETE` | `/webhooks` | `SUPER_ADMIN` | Outbound signed event webhooks |
| `GET` | `/health/live`, `/health/ready`, `/docs` | `[Public]` / Restricted | Probes & OpenAPI Swagger UI |

---

## 8. Key Transactional Workflows

### 8.1 Atomic Book Checkout (`POST /api/v1/borrowings/issue`)

```mermaid
sequenceDiagram
    participant Desk as Circulation Desk
    participant API as CirculationService
    participant DB as MySQL 8 (InnoDB)
    participant Q as BullMQ Queue

    Desk->>API: POST /borrowings/issue { member_code, copy_barcode }
    API->>DB: BEGIN TRANSACTION
    API->>DB: SELECT * FROM members + tier WHERE member_code=? FOR UPDATE
    API->>API: Verify ACTIVE, not expired, no block, unpaid fines <= threshold, active_loans < max_active_loans
    API->>DB: SELECT * FROM book_copies + book WHERE barcode=? FOR UPDATE
    API->>API: Verify status == AVAILABLE (or RESERVED for this member) & !is_reference_only
    API->>DB: SELECT holiday_date FROM holidays WHERE branch_id IN (?, NULL)
    API->>API: Compute holiday-aware due_date & snapshot fine_rate_paise
    API->>DB: INSERT INTO borrowings (...)
    API->>DB: UPDATE book_copies SET status='ISSUED' WHERE id=?
    API->>DB: UPDATE reservations (if fulfilling hold) SET status='FULFILLED'
    API->>DB: INSERT INTO audit_logs (action='BOOK_ISSUED', ...)
    API->>DB: COMMIT
    API->>Q: Enqueue issuance receipt email/in-app notification
    API-->>Desk: 201 Created { borrowing, due_date, receipt_url }
```

### 8.2 Return, Fine Freeze & Auto-Hold Promotion

```mermaid
sequenceDiagram
    participant Desk as Circulation Desk
    participant API as CirculationService
    participant DB as MySQL 8 (InnoDB)
    participant Q as BullMQ Queue

    Desk->>API: POST /borrowings/:id/return { condition_grade }
    API->>DB: BEGIN TRANSACTION
    API->>DB: SELECT borrowing + copy + member tier FOR UPDATE
    API->>API: Calculate billable late days excluding holidays & grace_days
    opt Late fee or damage fee > 0
        API->>DB: INSERT INTO fines (assessed_paise, finalized_at=NOW(), status='PENDING')
    end
    API->>DB: UPDATE borrowings SET status='RETURNED', return_date=NOW(), return_condition=?
    API->>DB: SELECT oldest QUEUED reservation FOR UPDATE
    alt Active Reservation Exists & condition in NEW/GOOD/FAIR
        API->>DB: UPDATE book_copies SET status='RESERVED'
        API->>DB: UPDATE reservations SET status='READY', assigned_copy_id=?, expires_at=NOW()+48h
        API->>Q: Enqueue HOLD_READY notification
    else No Reservation
        API->>DB: UPDATE book_copies SET status=(DAMAGED ? 'MAINTENANCE' : 'AVAILABLE')
    end
    API->>DB: INSERT INTO audit_logs (action='BOOK_RETURNED', ...)
    API->>DB: COMMIT
    API-->>Desk: 200 OK { borrowing, assessed_fines, next_hold }
```

### 8.3 Online Fine Payment (Razorpay / Stripe Webhook)

1. Patron requests `POST /api/v1/payments/online/order` with selected `fine_ids[]`.
2. Server validates ownership & computes exact remaining balance in paise (never trusting client amounts).
3. Creates gateway order + local `payments` row (`status = 'INITIATED'`).
4. Gateway sends signed webhook to `POST /api/v1/webhooks/payments/:provider`.
5. Server verifies HMAC signature against raw request body, checks idempotency (`gateway_payment_id UNIQUE`), wraps status update + `payment_allocations` + `fines` status update (`PAID`/`PARTIAL`) inside a single DB transaction, and enqueues receipt PDF + email delivery.

---

## 9. Security, Reliability & Operations Blueprint

### 9.1 Security Hardening Checklist

- **Environment Validation:** Fail fast on boot via Zod schema (`JWT_ACCESS_SECRET >= 32 chars`, `DB_*`, `REDIS_URL`, `CORS_ORIGINS`, `S3_*`). Never allow default secrets.
- **Passwords:** Always `bcryptjs` (cost `12`) or `argon2id`; remove plaintext fallback completely. Run a one-time migration script to hash any legacy plaintext records.
- **Strict CORS & Headers:** Explicit origin allowlist from `CORS_ORIGINS`, `helmet()` with tight CSP, `trust proxy` configured behind Nginx, `express.json({ limit: '1mb' })`.
- **Rate Limiting (Redis):** Auth endpoints (`10 req / 15 min` per IP+email), public OPAC/search (`60 req / min`), authenticated API (`300 req / min`), exports (`5 req / 10 min`).
- **File Uploads:** Memory/temp storage → verify MIME **and magic bytes** (`file-type`) allowing only JPEG/PNG/WebP for covers (max `2 MB`) and PDF/EPUB for e-books → rename to random UUID/ULID → resize covers with `sharp` → upload to S3/R2 object storage (never executable static serving from `src/uploads`).
- **Export Security:** Sanitize cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` before passing to `exceljs` to prevent CSV/Excel formula injection.
- **SQL Safety:** 100% parameterized queries; allowlist all dynamic `ORDER BY` columns and directions; escape `%`/`_` wildcards in `LIKE` queries.
- **Secrets & Logs:** Redact `authorization`, `cookie`, `password`, `token`, `mfa_secret` in Pino (`redact: [...]`).

### 9.2 Observability, Testing & Deployment

- **Health Probes:** `/api/v1/health/live` (process alive) and `/api/v1/health/ready` (`SELECT 1` on MySQL + `PING` on Redis).
- **Testing Pyramid:**
  - **Unit Tests (Vitest / Jest):** Holiday-aware due-date math, fine cap calculation, ISBN-10/13 check digits, permission matrix, CSV sanitization.
  - **Integration Tests (Supertest + Testcontainers MySQL 8):** Auth escalation rejection, concurrent double-issue race test (expect 1× `201`, 1× `409`), return + hold promotion + frozen fine verification, RBAC 403 checks across every module.
  - **Load Tests (k6):** Sustained OPAC search and desk checkout throughput targets (`p95 < 150ms` cached reads, `< 250ms` transactional writes).
- **Containerized Stack (`docker-compose.yml`):** `nginx` (TLS/reverse proxy), `api` (stateless Express, horizontally scalable), `worker` (BullMQ consumer), `mysql:8.0` (persistent volume + daily encrypted backup sidecar), `redis:7-alpine`, optional `meilisearch` and `minio` (local S3 dev).
- **CI/CD Pipeline (GitHub Actions):** ESLint → Unit tests → Migration dry-run + Integration tests against ephemeral MySQL 8 → `npm audit` / Trivy scan → Docker build & push → Zero-downtime rolling deploy with pre-deploy migrations.

---

## 10. Phased Implementation Roadmap (From Current Repo to Enterprise)

| Phase | Name | Primary Deliverables | Exit Criteria |
| :--- | :--- | :--- | :--- |
| **Phase 0** | **Stabilize & Secure** *(Critical — Do First)* | Add SQL schema migrations + seeds for existing 7 tables; unify auth middleware & protect all 9 open operational routers (plus add Admin RBAC to `settingsRoutes.js`); remove client `role` from `register`; remove plaintext password fallback & header logging; wrap `issueBook`/`returnBook` in transactions; fix `fineController` GET mutation & returned/paid accrual bug; read real `settings` values; harden Multer; add `helmet`, CORS allowlist, Zod validation, centralized error handler, `/api/health`; clean duplicate Axios clients. | Zero unauthenticated mutation routes; concurrent checkout race test passes; fine calculation unit tests pass; fresh DB bootstraps via single migrate+seed command. |
| **Phase 1** | **Core ILS Upgrade** | Refactor into modular monolith (`modules/*` under `/api/v1`); introduce `books` vs `book_copies` (barcodes/QR per copy); add `membership_tiers`, `holidays`, decoupled `fines` + `payments` (integer paise), refresh-token rotation, user-scoped `notifications`, immutable `audit_logs`; wire server-side `exceljs`/`pdfkit` exports; build public OPAC API & frontend alignment with [DESIGN.md](./DESIGN.md). | Full end-to-end barcode issue/return/renew/hold flow; verified PDF receipts & No-Dues certificates; OpenAPI 3.1 docs published; `lucide-react`/pills/gradients eliminated on frontend. |
| **Phase 2** | **Automation & Multi-Branch** | Add Redis + BullMQ worker; automated T-3/T-1/overdue/hold-expiry emails & templates; multi-branch & inter-branch transfers; ISBN lookup (OpenLibrary/Google Books); bulk CSV/Excel import & batch QR/barcode label PDFs; online payment gateway (Razorpay/Stripe) + signed webhooks; daily cash reconciliation. | Background jobs retry cleanly; webhook signatures & idempotency verified in integration tests; multi-branch isolation tested. |
| **Phase 3** | **Acquisitions, Spaces & Stocktake** | Vendors, budgets, POs, GRNs, patron book suggestions; serials/periodicals tracking; physical shelf stocktake audits & discrepancy reports; study-room/desk booking & AV equipment lending; library events/RSVP; reading lists, moderated reviews & digital e-book signed URLs. | End-to-end PO-to-shelf barcode creation; mobile scan stocktake discrepancy report verified; digital asset URLs expire cleanly. |
| **Phase 4** | **Ecosystem, Compliance & AI** | Campus SSO (OIDC/OAuth2) & MFA/TOTP; outbound signed webhooks; MARC21 / Dublin Core import-export & SIP2 kiosk adapter; Prometheus/OpenTelemetry dashboards; DPDP/GDPR export & anonymization; Meilisearch typo-tolerant indexing; optional AI semantic search, OCR ISBN ingestion, and demand forecasting. | Production observability alerts active; backup-restore drill verified; load test meets SLA targets. |

---

## 11. Immediate First Sprint Checklist (Concrete Repo Actions)

Before adding any new features, execute these high-impact fixes on the existing codebase:

- [ ] Add `server/src/db/migrations/001_initial_schema.sql` and `002_seed_defaults.sql` matching the live tables.
- [ ] Replace `middleware/auth.js`, `authMiddleware.js`, and `admin.js` with unified `authenticate.js` + `authorize.js` and mount them across **all** 9 currently open operational routers (and restrict `PUT /api/settings` to `Admin`).
- [ ] Lock `POST /api/auth/register` to always assign `"Student"` (or restrict creation to `Admin`) and remove plaintext password comparison in `authController.js`.
- [ ] Wrap `borrowController.issueBook` and `returnBook` in `withTransaction()` with `SELECT ... FOR UPDATE`, read `borrow_days` and `max_books` from `settings`, and check member active loans.
- [ ] Rewrite `fineController.getFines` as a pure read (no DB updates inside `GET`), read `fine_per_day` from `settings`, and freeze fines upon return/payment.
- [ ] Add borrowing/unpaid-fine integrity checks to `memberController.deleteMember`.
- [ ] Harden `bookRoutes.js` Multer config (`fileFilter`, `limits.fileSize: 2 * 1024 * 1024`, absolute upload path with auto-mkdir, random filename).
- [ ] Install `helmet`, `express-rate-limit`, `zod`, and `pino`; add centralized error handler, 404 JSON response, `/api/health`, and graceful shutdown in `server.js`.
- [ ] Remove duplicate `client/src/services/api.js` (keep `client/src/api/axios.js` using `import.meta.env.VITE_API_URL`), and replace hardcoded `http://localhost:5000` / `5173` URLs with env variables.
- [ ] Update `README.md` to accurately reflect actual routes, schema, setup migrations, and companion specs ([DESIGN.md](./DESIGN.md), `BACKEND_ARCHITECTURE.md`).
