# Librarium — Institutional Library Operations & Integrated Library System (ILS)

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![React](https://img.shields.io/badge/React-19-blue)
![Node.js](https://img.shields.io/badge/Node.js-20_Express_4-green)
![MySQL](https://img.shields.io/badge/Database-MySQL_8-orange)

Librarium is a full-stack Integrated Library System (ILS) built with **React 19 + Vite + Tailwind CSS v4** on the frontend and **Node.js 20 + Express 4 + MySQL 8** on the backend. It combines a modular `/api/v1` domain architecture (with backward-compatible `/api/*` legacy routes), transactional circulation, Code-128B patron ID cards, multi-branch transfers, procurement & study spaces, signed digital asset access, observability metrics, standards interchange (MARC21, Dublin Core, 3M SIP2), DPDP/GDPR compliance, MFA/OIDC SSO, and Docker + GitHub Actions CI.

### Companion Specifications

- [DESIGN.md](./DESIGN.md) — Institutional UI/UX & Design System Specification (tokens, typography, component standards, Section 10 verification checklist)
- [BACKEND_ARCHITECTURE.md](./BACKEND_ARCHITECTURE.md) — Backend Architecture, Security Audit & Enterprise Replan
- [server/src/docs/openapi.yaml](./server/src/docs/openapi.yaml) — OpenAPI 3.1 specification (served interactively at `/api/v1/docs` and `/api/v1/openapi.json`)

---

## Platform Capabilities (Phases 0–4)

### Phase 0 & Phase 1 — Core ILS, Modular `/api/v1`, RBAC & Patron Engagement
- **Authentication, RBAC & Session Security:** JWT access tokens + HTTP-only refresh token rotation, account lockout tracking, role-permission matrix (`Super Admin`, `Admin`, `Librarian`, `Assistant`, `Student`, `Faculty`, `Public`), and admin user management (`/api/v1/auth/*`, `/api/v1/admin/users/*`).
- **Modular `/api/v1` Domain Architecture:** Organized under `server/src/modules/` alongside legacy `/api/*` routes for backward compatibility, standardized envelopes (`apiResponse.js`), Zod request validation (`validate.js`), Pino structured logging, Helmet, CORS allowlisting, and rate limiting.
- **Catalog, Copies & Public OPAC:** Copy-level inventory (`book_copies` with accession barcodes), ISBN-10/ISBN-13 normalization (`server/src/utils/isbn.js`), cover uploads (`/uploads/*`), QR-linked public holdings (`/book/:id`), public OPAC (`/opac`), and acquisition suggestions/voting/reviews (`/acquisitions`).
- **Transactional Circulation, Holds & Fines:** Atomic issue/return/renewal flows with branch & holiday policy enforcement (`datePolicy.js`), patron holds/reservations, paise-accurate fine assessment, waivers, payment allocations, and CSV/PDF/Excel exports (`csvSafe.js`).
- **System Administration & Stocktake Audits:** Multi-branch registry, holiday calendar, announcements, user-scoped notifications, immutable audit logs, health probes (`/api/v1/health/live`, `/api/v1/health/ready`), and inventory stocktake audits (`/audits`).

### Member Identity Cards & Desk Scanner
- **Code-128B Barcode PDFs & Desk Lookup:** Pure JS Code-128B barcode encoding (`server/src/utils/code128.js`, `client/src/utils/code128.js`), printable PDF patron ID cards (`GET /api/v1/members/:id/card/pdf`), batch label sheets (`POST /api/v1/members/cards/labels/pdf`), clearance certificates (`GET /api/v1/members/:id/clearance/pdf`), card revocation, and barcode scanner desk lookup (`/id-cards`, `GET /api/v1/members/scan/:code`).

### Phase 2 — Automation & Multi-Branch Transfers
- **In-Process Automation & Templates:** Scheduled job execution (`server/src/modules/automation/automation.service.js`) for overdue sweeps, due-soon reminders, hold expiry, and reservation notifications (`scheduled_jobs_log`), configurable `notification_templates`, and user `notification_preferences` (`/automations`).
- **Inter-Branch Transfers:** Copy-level transfer dispatch, transit tracking, receipt, and cancellation across library branches (`interlibrary_transfers`, `/transfers`).

### Phase 3 — Procurement, Spaces, Digital Signed URLs & Events
- **Procurement, Vendors, Budgets & Serials:** Vendor directory, fiscal budgets, purchase order lifecycle & receiving into catalog stock, and serials/periodicals issue tracking (`/procurement`).
- **Study Spaces & Equipment Loans:** Study room/seat bookings and library equipment inventory checkout/return (`/spaces`).
- **Digital Library Signed URLs, Reading Lists & Events:** Short-lived HMAC-signed asset access URLs (`GET /api/v1/assets/:id/signed-url` -> `GET /api/v1/digital/access/:token`), course reading lists, and library events with RSVP & attendance tracking (`/events`).

### Phase 4 — Ecosystem, Security, Standards & Smart Search
- **RFC 6238 TOTP MFA & OIDC SSO:** Pure `node:crypto` TOTP 2FA (`server/src/utils/totp.js`) with backup codes (`GET/POST /api/v1/auth/mfa/*`), login MFA challenge (`MFA_REQUIRED`), and OIDC SSO provider configuration, authorize URL generation, and signed callback provisioning (`/api/v1/auth/sso/*`, `/api/v1/ecosystem/sso-providers`).
- **Observability & Telemetry:** In-memory HTTP latency histogram and route counters (`server/src/middleware/metrics.js`), Prometheus 0.0.4 exposition (`GET /api/v1/metrics`), and live telemetry snapshot (`GET /api/v1/ecosystem/telemetry`).
- **Outbound HMAC-SHA256 Webhooks:** Subscribed webhook endpoints with masked secrets, `X-Librarium-Signature` HMAC-SHA256 signing, test pings, and delivery audit logs (`/api/v1/ecosystem/webhooks*`).
- **Catalog Standards & 3M SIP2 Kiosk:** Dublin Core XML and MARC21 JSON export/import with deduplication (`/api/v1/ecosystem/catalog/*`) plus a 3M SIP2 kiosk protocol adapter (`93` login, `63` patron info, `17` item info, `11` checkout, `09` checkin with `AY`/`AZ` 4-hex checksums at `POST /api/v1/ecosystem/sip2/message`).
- **DPDP / GDPR Compliance:** Patron data portability JSON export (`GET /api/v1/compliance/members/:id/export`), PII anonymization with active-loan/unpaid-fine conflict guards (`409 COMPLIANCE_BLOCKED`) and ID card revocation (`POST /api/v1/compliance/members/:id/anonymize`), and compliance request ledger (`/api/v1/compliance/requests`).
- **Smart Search, OCR ISBN Extraction & Demand Forecasting:** Damerau-Levenshtein typo-tolerant search (`GET /api/v1/ecosystem/search/smart`), raw OCR text ISBN extractor (`POST /api/v1/ecosystem/ocr/isbn-parse`), and 90-day borrow/hold/vote demand forecasting (`GET /api/v1/ecosystem/forecasting/demand`), surfaced in the 5-tab `/ecosystem` workstation.

---

## Tech Stack

- **Frontend:** React 19, Vite 8, React Router DOM 7, Tailwind CSS v4, Axios, Recharts, Tabler Icons (`react-icons/tb`), `react-qr-code`, `jspdf`, `jspdf-autotable`, `xlsx`, `file-saver`, `sweetalert2`, `react-toastify`
- **Backend:** Node.js 20, Express 4, MySQL2 (`mysql2/promise`), `bcryptjs`, `jsonwebtoken`, `multer`, `pdfkit`, `exceljs`, `helmet`, `express-rate-limit`, `zod`, `pino`, `cors`, `dotenv`
- **Database & Infrastructure:** MySQL 8.0 (`utf8mb4_unicode_ci`), Docker & Docker Compose v2, Nginx 1.27 Alpine, GitHub Actions

---

## Project Structure

```text
librarium/
├── .github/
│   └── workflows/
│       └── ci.yml                          # GitHub Actions CI (server tests + client lint/build/UI policy)
├── client/
│   ├── Dockerfile                          # Multi-stage Vite build -> Nginx 1.27 Alpine
│   ├── nginx.conf                          # SPA fallback, gzip, asset caching, /api/ & /uploads/ proxy
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── api/axios.js                    # Legacy /api & /api/v1 Axios clients with refresh interceptors
│       ├── components/                     # UI, layout, and domain components
│       ├── context/                        # AuthContext, ThemeContext
│       ├── layouts/                        # MainLayout, ThemeToggle
│       ├── pages/                          # 25 pages including Opac, IdCards, Transfers, Automations, Procurement, Spaces, Events, Audits, Ecosystem
│       ├── routes/                         # AppRoutes, PrivateRoute, AdminRoute, StudentRoute
│       ├── services/                       # Domain & phased API clients (phase2Service, phase3Service, phase4Service, etc.)
│       └── utils/                          # env.js, chartPalette.js, code128.js, exportPDF.js, exportExcel.js, formatDate.js
├── server/
│   ├── Dockerfile                          # Node 20 Alpine runtime (non-root node user, port 5000)
│   ├── package.json
│   ├── server.js                           # HTTP server bootstrap, automation scheduler & graceful shutdown
│   ├── src/
│   │   ├── app.js                          # Express app factory, security middleware & /api + /api/v1 routing
│   │   ├── config/                         # db.js, env.js, logger.js
│   │   ├── controllers/                    # Legacy /api/* controllers
│   │   ├── db/
│   │   │   ├── migrate.js                  # Migration runner (001–011), Phase 1 backfill & bcrypt upgrade
│   │   │   ├── seed.js                     # Default settings & initial Admin user seeder
│   │   │   └── migrations/                 # 001_initial_schema.sql .. 011_seed_phase4.sql
│   │   ├── docs/
│   │   │   └── openapi.yaml                # OpenAPI 3.1 specification
│   │   ├── middleware/                     # authenticate.js, authorize.js, validate.js, errorHandler.js, metrics.js
│   │   ├── modules/                        # 14 modular /api/v1 domains
│   │   │   ├── acquisitions/               # Vendors, budgets, purchase orders, serials
│   │   │   ├── auth/                       # Login, refresh, sessions, MFA/TOTP, OIDC SSO, admin users
│   │   │   ├── automation/                 # Scheduled jobs, templates, notification preferences
│   │   │   ├── catalog/                    # Books, copies, covers, public catalog
│   │   │   ├── circulation/                # Issue, return, renew, holds
│   │   │   ├── digital/                    # Signed digital assets, reading lists, events
│   │   │   ├── ecosystem/                  # Telemetry, SSO admin, webhooks, MARC21/DC, SIP2, DPDP, Smart Search/AI
│   │   │   ├── engagement/                 # Acquisition requests/votes, reviews, audits
│   │   │   ├── fines/                      # Fines, waivers, payments, allocations
│   │   │   ├── members/                    # Members, tiers, blocks, Code-128B cards, clearance PDFs
│   │   │   ├── reports/                    # Aggregated reports & exports
│   │   │   ├── spaces/                     # Study spaces, bookings, equipment loans
│   │   │   ├── system/                     # Branches, holidays, audit logs, health probes, notifications, announcements
│   │   │   └── transfers/                  # Inter-branch copy transfers
│   │   ├── routes/                         # Legacy /api/* routers & docsRoutes.js
│   │   ├── services/                       # Shared domain services (activityService, auditService, notificationService, reportService)
│   │   └── utils/                          # apiResponse.js, code128.js, csvSafe.js, datePolicy.js, isbn.js, totp.js
│   └── tests/                              # Node.js test runner suites (72+ unit & integration tests)
├── docker-compose.yml                      # MySQL 8.0 + API + Nginx Web stack
├── DESIGN.md
├── BACKEND_ARCHITECTURE.md
└── README.md
```

---

## Database Migrations (`001`–`011`)

Running `npm run migrate` inside `server/` executes all SQL files in `server/src/db/migrations/` in order, runs idempotent Phase 1 schema evolution and backfills, and bcrypt-hashes any legacy plaintext passwords:

| Migration | Scope |
| :--- | :--- |
| `001_initial_schema.sql` | Phase 0 core tables (`users`, `books`, `members`, `borrowings`, `settings`, `activities`, `notifications`) |
| `002_seed_defaults.sql` | Default institutional `settings` row |
| `003_phase1_core_ils.sql` | Branches, membership tiers, RBAC (`roles`, `permissions`, `role_permissions`, `user_roles`), `refresh_tokens`, `book_copies`, `holidays`, `reservations`, `fines`, `payments`, `payment_allocations`, `audit_logs`, `acquisition_requests`, `acquisition_votes`, `book_reviews`, `announcements`, `inventory_audits`, `inventory_audit_scans` |
| `004_seed_phase1.sql` | Default branch, membership tiers, RBAC roles & permission grants |
| `005_member_cards.sql` | `member_cards` table for Code-128B patron card barcodes & revocation |
| `006_phase2_automation_multibranch.sql` | `interlibrary_transfers`, `notification_templates`, `notification_preferences`, `scheduled_jobs_log` |
| `007_seed_phase2.sql` | Default Phase 2 notification templates |
| `008_phase3_acquisitions_spaces_digital.sql` | `vendors`, `budgets`, `purchase_orders`, `purchase_order_items`, `serial_subscriptions`, `serial_issues`, `study_spaces`, `space_bookings`, `equipment_items`, `equipment_loans`, `digital_assets`, `reading_lists`, `reading_list_items`, `library_events`, `event_registrations` |
| `009_seed_phase3.sql` | Sample study spaces, equipment, reading lists, and library events |
| `010_phase4_ecosystem_compliance.sql` | `user_mfa_secrets`, `sso_providers`, `outbound_webhooks`, `webhook_deliveries`, `compliance_requests`, `ai_search_logs` |
| `011_seed_phase4.sql` | Default inactive `CAMPUS-OIDC` provider and `SIEM Audit Forwarder` webhook |

---

## Running with Docker Compose

Start the full stack (MySQL 8.0, Express API with automatic migrations, and Nginx-served React frontend):

```bash
docker compose up --build -d
```

- **Web UI (Nginx):** `http://localhost:8080` (proxies `/api/` and `/uploads/` to `api:5000`)
- **API Server:** `http://localhost:5000` (health readiness probe at `GET /api/v1/health/ready`, OpenAPI Explorer at `/api/v1/docs`)
- **MySQL 8.0:** persistent named volume `librarium_mysql_data`, database `librarium`

To seed the initial `Admin` user inside the running stack:

```bash
docker compose exec api node src/db/seed.js
```

Override defaults (`JWT_SECRET`, `DB_USER`, `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `CORS_ORIGINS`, `VITE_PUBLIC_URL`) via environment variables or a root `.env` file before running `docker compose up`.

---

## Local Development Setup

### 1. Install Dependencies

```bash
cd server && npm ci
cd ../client && npm ci
```

### 2. Configure Environment Variables

Create `server/.env`:

```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=librarium
JWT_SECRET=your_long_random_jwt_secret
CORS_ORIGINS=http://localhost:5173
```

Optionally create `client/.env` for local Vite development:

```env
VITE_API_URL=http://localhost:5000/api
VITE_PUBLIC_URL=http://localhost:5173
```

### 3. Migrate, Seed & Run

```bash
# Run migrations 001-011 and seed default Admin + settings
cd server
npm run migrate
npm run seed
npm run dev

# In a separate terminal, start Vite dev server
cd client
npm run dev
```

---

## Testing, Verification & CI

### Local Verification

```bash
# Backend unit & integration suites (72+ tests across 10 files)
cd server
npm test

# Frontend lint & production build
cd client
npm run lint
npm run build
```

### GitHub Actions CI

[`.github/workflows/ci.yml`](./.github/workflows/ci.yml) runs on every `push` and `pull_request` to `main` and `master`:

1. **`server-test`** (Node 20, `working-directory: server`): installs dependencies with `npm ci` and runs `npm test` across `server/tests/*.test.js`.
2. **`client-build`** (Node 20, `working-directory: client`): runs `npm ci`, `npm run lint`, `npm run build`, and enforces zero banned UI patterns from `DESIGN.md` Section 10 (`lucide-react`, `rounded-full`/`2xl`/`3xl`, `bg-gradient-to-`, purple/indigo/violet/pink classes & hex values).

---

## License

This project is licensed under the MIT License.

**Developer:** Chinmoy Kalita ([GitHub](https://github.com/chinmoykk3))
