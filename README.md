# Librarium — Institutional Library Operations & Circulation Platform

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![React](https://img.shields.io/badge/React-19-blue)
![Node.js](https://img.shields.io/badge/Node.js-Express_4-green)
![MySQL](https://img.shields.io/badge/Database-MySQL_8-orange)

Librarium is a full-stack Library Management System built with **React 19 + Vite + Tailwind CSS v4** on the frontend and **Node.js + Express + MySQL2** on the backend. It manages catalog inventory, patron records, circulation (issue/return), overdue fine tracking, QR-linked public book pages, activity logs, notifications, institutional settings, and reporting exports.

### Companion Specifications

- [DESIGN.md](./DESIGN.md) — Official UI/UX & Design System Specification (tokens, typography, component standards)
- [BACKEND_ARCHITECTURE.md](./BACKEND_ARCHITECTURE.md) — Backend Architecture, Security Audit & Enterprise Replan

---

## Core Features

- **Authentication & RBAC:** JWT-based authentication (`Admin` and `Student` roles), protected API routes, and profile management.
- **Catalog & QR Public Holdings:** Full book CRUD with cover image uploads, stock availability tracking (`available / quantity`), QR code modal generation, and unauthenticated public catalog pages at `/book/:id`.
- **Patron Management:** Member CRUD with membership types (`Student`, `Faculty`, `Staff`, etc.) and deletion guards against active loans or unpaid fines.
- **Transactional Circulation:** Atomic book issuance and return with `settings`-driven loan duration (`borrow_days`), max concurrent loans (`max_books`), and automatic stock updates.
- **Fines Ledger:** Read-only fine computation using `settings.fine_per_day`, frozen fine amounts on returned/paid records, and fine settlement.
- **Dashboard & Reports:** Real-time library KPIs, circulation/category charts, overdue monitoring, activity feed, notifications, and client-side PDF/Excel/print exports.
- **Global Search & Settings:** Cross-entity search (`books`, `members`, `borrowings`) and configurable library metadata and circulation policies.

---

## Tech Stack

- **Frontend:** React 19, Vite, React Router DOM, Tailwind CSS v4, Axios, Recharts, Tabler Icons (`react-icons/tb`), `react-qr-code`, `jspdf`, `jspdf-autotable`, `xlsx`, `file-saver`, `sweetalert2`, `react-toastify`
- **Backend:** Node.js, Express 4, MySQL2 (`mysql2/promise`), `jsonwebtoken`, `bcryptjs`, `multer`, `helmet`, `express-rate-limit`, `zod`, `pino`, `cors`, `dotenv`
- **Database:** MySQL (InnoDB, `utf8mb4`)

---

## Project Structure

```text
librarium/
├── client/
│   ├── .env.example                    # Frontend env template (VITE_API_URL, VITE_PUBLIC_URL)
│   ├── index.html
│   ├── package.json
│   └── src/
│       ├── api/axios.js                # Single Axios instance with JWT & 401 interceptors
│       ├── assets/
│       ├── components/                 # Domain & common UI components (books, dashboard, reports, etc.)
│       ├── context/                    # AuthContext, ThemeContext
│       ├── hooks/
│       ├── layouts/                    # MainLayout, ThemeToggle
│       ├── pages/                      # Login, Dashboard, Books, Members, Borrowings, Fines, Reports, BookPublic, Profile, Settings
│       ├── routes/                     # AppRoutes, PrivateRoute, AdminRoute
│       ├── services/                   # API service modules (bookService, memberService, borrowService, etc.)
│       └── utils/                      # env.js, chartPalette.js, exportPDF.js, exportExcel.js, formatDate.js
├── server/
│   ├── package.json
│   ├── server.js                       # HTTP server bootstrap & graceful shutdown
│   └── src/
│       ├── app.js                      # Express app factory & middleware pipeline
│       ├── config/                     # db.js, env.js, logger.js
│       ├── controllers/                # 12 domain controllers
│       ├── db/
│       │   ├── migrations/             # 001_initial_schema.sql, 002_seed_defaults.sql
│       │   ├── migrate.js              # Schema migration & legacy password hash runner
│       │   └── seed.js                 # Default settings & initial admin seeder
│       ├── middleware/                 # authenticate.js, authorize.js, validate.js, errorHandler.js
│       ├── routes/                     # 12 Express routers
│       ├── services/                   # activityService, notificationService, reportService
│       └── uploads/                    # Local book cover image uploads
├── DESIGN.md
├── BACKEND_ARCHITECTURE.md
└── README.md
```

---

## Getting Started

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/yourusername/librarium.git
cd librarium

cd server
npm install

cd ../client
npm install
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

Create `client/.env` from [`client/.env.example`](./client/.env.example):

```bash
cp client/.env.example client/.env
```

```env
VITE_API_URL=http://localhost:5000/api
# VITE_PUBLIC_URL=http://localhost:5173
```

### 3. Bootstrap the MySQL Database

Ensure your MySQL database (`DB_NAME`, e.g., `librarium`) exists, then run migrations and seed defaults from `server/`:

```bash
cd server
npm run migrate
npm run seed
```

- `npm run migrate` executes `src/db/migrations/001_initial_schema.sql` and `002_seed_defaults.sql`, and bcrypt-hashes any legacy plaintext passwords in `users`.
- `npm run seed` ensures the default `settings` row and an initial `Admin` user exist.

### 4. Run the Application

**Backend (`http://localhost:5000`):**

```bash
cd server
npm run dev
```

**Frontend (`http://localhost:5173`):**

```bash
cd client
npm run dev
```

### 5. Verification & Build Scripts

```bash
# Backend tests
cd server
npm test

# Frontend lint & production build
cd client
npm run lint
npm run build
```

---

## Database Schema (7 MySQL Tables)

| Table | Purpose & Key Columns |
| :--- | :--- |
| `users` | Staff/patron login accounts (`id`, `full_name`, `email`, `password`, `phone`, `role`) |
| `books` | Catalog holdings (`id`, `title`, `author`, `category`, `isbn`, `quantity`, `available`, `published_year`, `image`) |
| `members` | Registered library patrons (`id`, `full_name`, `email`, `phone`, `address`, `membership_type`, `join_date`) |
| `borrowings` | Circulation ledger (`id`, `member_id`, `book_id`, `issue_date`, `due_date`, `return_date`, `status`, `fine`, `fine_paid`) |
| `settings` | Institutional profile & circulation policy (`id`, `library_name`, `library_email`, `library_phone`, `library_address`, `borrow_days`, `fine_per_day`, `max_books`) |
| `activities` | Recent system activity log (`id`, `title`, `message`, `type`, `created_at`) |
| `notifications` | System notifications (`id`, `title`, `message`, `type`, `is_read`, `created_at`) |

---

## Implemented API Endpoints

All `/api/*` endpoints (except public health, auth login/register, and public single-book lookup) require a valid `Authorization: Bearer <token>` JWT. Admin-only mutations enforce `role === "Admin"`.

### System & Static Assets

| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | API status message |
| `GET` | `/api/health` | Public | Database connectivity health check |
| `GET` | `/uploads/:filename` | Public | Static uploaded book cover images |

### Authentication (`/api/auth`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT + user profile |
| `POST` | `/api/auth/register` | Public | Register a new `Student` account |

### Books (`/api/books`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/books` | Authenticated | List all catalog books |
| `GET` | `/api/books/:id` | Public | Fetch single book record (powers `/book/:id` QR page) |
| `POST` | `/api/books` | Admin | Create book with optional cover image upload (`multipart/form-data`) |
| `PUT` | `/api/books/:id` | Admin | Update book details and optional cover image |
| `DELETE` | `/api/books/:id` | Admin | Delete book (blocked if referenced by borrowing records) |

### Members (`/api/members`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/members` | Authenticated | List all library members |
| `GET` | `/api/members/:id` | Authenticated | Fetch single member |
| `POST` | `/api/members` | Admin | Add a new member |
| `PUT` | `/api/members/:id` | Admin | Update member details |
| `DELETE` | `/api/members/:id` | Admin | Delete member (blocked if active loans or unpaid fines exist) |

### Borrowings (`/api/borrowings`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/borrowings` | Authenticated | List circulation records with member & book details |
| `POST` | `/api/borrowings/issue` | Admin | Issue a book transactionally using `settings` limits & loan period |
| `PUT` | `/api/borrowings/return/:id` | Admin | Return a borrowed book, restore stock, and freeze any overdue fine |

### Fines (`/api/fines`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/fines` | Authenticated | Read fine ledger (computes accrued fine for active overdue loans; preserves frozen returned/paid fines) |
| `PUT` | `/api/fines/pay/:id` | Admin | Mark fine as paid |

### Dashboard, Reports & Search

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard` | Authenticated | Dashboard summary metrics, chart data, and recent records |
| `GET` | `/api/reports` | Authenticated | Aggregated borrowing, book, and member report payload |
| `GET` | `/api/search?q=` | Authenticated | Global keyword search across books, members, and borrowings |

### Profile, Settings, Activity & Notifications

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/profile` | Authenticated | Get current user's profile |
| `PUT` | `/api/profile` | Authenticated | Update current user's profile |
| `GET` | `/api/settings` | Authenticated | Read library info & circulation policy |
| `PUT` | `/api/settings` | Admin | Update library info & circulation policy |
| `GET` | `/api/activity` | Authenticated | List recent activity log entries |
| `POST` | `/api/activity` | Admin | Record an activity entry |
| `DELETE` | `/api/activity` | Admin | Clear activity log |
| `GET` | `/api/notifications` | Authenticated | List notifications |
| `POST` | `/api/notifications` | Admin | Create notification |
| `PUT` | `/api/notifications/:id/read` | Authenticated | Mark notification as read |
| `PUT` | `/api/notifications/read/all` | Authenticated | Mark all notifications as read |
| `DELETE` | `/api/notifications/:id` | Admin | Delete a notification |
| `DELETE` | `/api/notifications` | Admin | Clear all notifications |

---

## Frontend Routes

- `/` — Sign-in page
- `/book/:id` — Public QR-accessible book holding page
- `/dashboard`, `/books`, `/members`, `/borrowings`, `/fines`, `/reports`, `/profile`, `/settings` — Authenticated application views
- `/add-book`, `/books/edit/:id`, `/add-member`, `/members/edit/:id`, `/issue-book` — Admin management views

---

## License

This project is licensed under the MIT License.

**Developer:** Chinmoy Kalita ([GitHub](https://github.com/chinmoykk3))
