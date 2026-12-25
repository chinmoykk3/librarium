# Librarium — Official UI/UX & Design System Specification

> **Document Status:** Canonical Design Standard  
> **Application:** Librarium — Institutional Library Operations & Circulation Platform  
> **Stack:** React 19 · Vite · Tailwind CSS v4 · Recharts · Express · MySQL  
> **Design Posture:** Authoritative, high-contrast, archival-grade institutional web application.

---

## 1. Design Philosophy & Visual Direction

Librarium is an operational platform for managing catalog inventory, patron records, circulation ledgers, overdue fines, QR-linked public holdings, and institutional reporting. Its interface must carry the quiet authority of an official university, municipal, or national archive system—never a consumer SaaS template or decorative startup dashboard.

### Core Principles

1. **Institutional Restraint over Decoration**  
   Hierarchy is established through typography, spatial alignment, hairline `1px` borders, and disciplined surface contrast—never through drop shadows, glowing orbs, animated gradients, or floating cards.
2. **Flat Architectural Surfaces**  
   Every panel sits on an explicit tonal step with a crisp `1px` structural rule. Depth comes from border contrast and background stepping, not heavy blur or colored shadows.
3. **Tabular Precision**  
   Library operations are data-dense. All ISBNs, call numbers, stock ratios (`available / quantity`), dates, fine amounts (`₹`), and record IDs use monospace or tabular-numeral alignment for rapid vertical scanning.
4. **Zero Visual Noise**  
   Every element on screen must earn its pixels by communicating state, enabling a workflow, or framing data.

---

## 2. Hard Prohibitions (Strict Anti-Patterns)

To preserve official institutional credibility, the following patterns are **strictly forbidden** across all CSS, JSX components, charts, and modals:

| Prohibited Pattern | Rationale | Official Replacement |
| :--- | :--- | :--- |
| **`lucide-react` icons** | Overused generic SaaS visual signature; inconsistent with institutional UI. | **`react-icons/tb` (Tabler Icons)** or **`react-icons/hi2` (Heroicons v2)** with uniform `1.5px` stroke, plus custom geometric SVG crest. Uninstall `lucide-react`. |
| **Purple / Indigo / Violet / Pink hues** | Associated with consumer AI templates (`bg-purple-*`, `indigo-*`, `#8B5CF6`, `#EC4899`). | Neutral slate surfaces paired with **Civic Slate-Blue (`#1D4ED8` / `#2563EB`)** and semantic emerald, ochre-amber, and crimson. |
| **Gradients & Blur Orbs** | No `bg-gradient-to-*`, no `blur-2xl` card glows, no multi-stop hero panels. | Solid, flat surfaces with `1px` hairline borders and matte tonal separation. |
| **Pills (`rounded-full`)** | Bubbly pill badges, pill buttons, pill search bars, and circular counters cheapen ledger UI. | Rectangular / crisp-corner tags (`rounded-[2px]` or `rounded-[3px]`) with `1px` borders and square `6px × 6px` status indicators. |
| **Large Rounded Corners** | Overly soft `rounded-2xl` / `rounded-3xl` containers feel playful rather than official. | Crisp structural radii: `2px` (tags), `4px` (inputs/buttons), `6px` (cards/tables/modals). |
| **Emojis & Hype Copy** | No `📚`, `🔍`, `👋`, `✔`, `📋`, `🗂`, and no inaccurate *"AI Powered"* marketing slogans. | Clean text labels, Tabler/Heroicons stroke glyphs, and accurate institutional terminology (*"Library Operations & Circulation System"*). |

---

## 3. Color System & Surface Tokens

Librarium supports **Dark Mode (Archival Slate)** as its default operational workspace and **Light Mode (Ledger Paper)** for bright reading rooms and print-adjacent workflows. Both modes share the same semantic discipline.

### 3.1 Dark Mode Tokens (Default — Archival Slate)

| Token Role | Hex | Tailwind / CSS Usage | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0B0F14` | `bg-[#0B0F14]` | Primary viewport backdrop |
| `--bg-surface` | `#11161D` | `bg-[#11161D]` | Cards, tables, modals, sidebar |
| `--bg-elevated` | `#171E27` | `bg-[#171E27]` | Table headers, input fields, hover rows |
| `--bg-subtle` | `#1D2632` | `bg-[#1D2632]` | Active row / selected control background |
| `--border-hairline` | `#232D3B` | `border-[#232D3B]` | Standard `1px` container & table dividers |
| `--border-strong` | `#334155` | `border-[#334155]` | Input borders, focused edges, active tabs |
| `--text-primary` | `#F1F5F9` | `text-[#F1F5F9]` | Headings, primary cell values |
| `--text-secondary` | `#94A3B8` | `text-[#94A3B8]` | Labels, metadata, column headers |
| `--text-muted` | `#64748B` | `text-[#64748B]` | Placeholders, timestamps, disabled text |

### 3.2 Light Mode Tokens (Ledger Paper)

| Token Role | Hex | Purpose |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | Primary viewport backdrop |
| `--bg-surface` | `#FFFFFF` | Cards, tables, modals, sidebar |
| `--bg-elevated` | `#F1F5F9` | Table headers, input backgrounds |
| `--border-hairline` | `#E2E8F0` | Structural `1px` borders |
| `--border-strong` | `#CBD5E1` | Input outlines & focus dividers |
| `--text-primary` | `#0F172A` | Primary ink |
| `--text-secondary` | `#475569` | Secondary labels & metadata |
| `--text-muted` | `#64748B` | Placeholders & captions |

### 3.3 Brand & Semantic Accents (No Purple, No Gradients)

| Semantic Role | Dark Mode Fill / Ink | Light Mode Fill / Ink | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Action (Civic Blue)** | `#2563EB` (hover `#1D4ED8`) | `#1D4ED8` (hover `#1E40AF`) | Primary CTAs (`Add Book`, `Issue Book`, `Save`), active nav indicator |
| **Available / Returned / Paid** | Text `#34D399`, Bg `#064E3B/40`, Border `#065F46` | Text `#15803D`, Bg `#F0FDF4`, Border `#BBF7D0` | In-stock holdings, returned circulation, settled fines |
| **Issued / Pending / Due** | Text `#FBBF24`, Bg `#451A03/40`, Border `#78350F` | Text `#B45309`, Bg `#FFFBEB`, Border `#FDE68A` | Active loans, unpaid fines, warning confirmations |
| **Overdue / Out of Stock / Danger** | Text `#F87171`, Bg `#450A0A/40`, Border `#7F1D1D` | Text `#B91C1C`, Bg `#FEF2F2`, Border `#FECACA` | Overdue items, zero availability, delete actions |
| **Neutral / Archive** | Text `#CBD5E1`, Bg `#1E293B`, Border `#334155` | Text `#334155`, Bg `#F1F5F9`, Border `#CBD5E1` | Categories, membership tiers, inactive states |

### 3.4 Chart Palette (Recharts)

Replace all purple/pink chart colors (`#8B5CF6`, `#EC4899`) with an institutional analytical palette:

```js
export const CHART_PALETTE = [
  "#2563EB", // Civic Blue (Primary series)
  "#0F766E", // Archival Teal
  "#D97706", // Ochre Amber
  "#475569", // Slate
  "#0284C7", // Steel Sky
  "#15803D", // Forest Green
  "#B91C1C", // Crimson (Alerts/Overdue)
  "#64748B", // Muted Slate
];
```

- Gridlines: `1px` solid `#232D3B` (dark) / `#E2E8F0` (light), no heavy dashed noise (`strokeDasharray="2 4"` max).
- Bar geometry: Crisp `2px` top corner radius (`radius={[2, 2, 0, 0]}`), never rounded tubes (`10px`).
- Donut / Pie geometry: Clean `1px` stroke separator matching `--bg-surface`, no outer drop shadows.

---

## 4. Typography System

### Font Stack

- **Primary UI & Tables (`--font-sans`):** `'IBM Plex Sans', 'Inter', system-ui, -apple-system, sans-serif`
- **Editorial / Institutional Masthead (`--font-serif`):** `'IBM Plex Serif', Georgia, serif` (used selectively for the Librarium wordmark, login institutional title, and public catalog book title on `/book/:id`)
- **Identifiers & Ledger Values (`--font-mono`):** `'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace`

### Type Scale & Rules

| Role | Size / Line-Height | Weight | Tracking | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Page Title** | `24px` (`1.5rem`) / `32px` | `600` (SemiBold) | `-0.02em` | Never oversized `4xl`/`6xl` hero headers inside app pages |
| **Section Heading** | `16px` (`1rem`) / `24px` | `600` (SemiBold) | `-0.01em` | Card & chart panel titles |
| **Card / KPI Value** | `28px` (`1.75rem`) / `34px` | `600` (SemiBold) | `-0.02em` | Enforce `tabular-nums` (`font-variant-numeric: tabular-nums`) |
| **Body / Table Cell** | `14px` (`0.875rem`) / `20px` | `400` / `500` | `0` | Primary readable density |
| **Table Column Header** | `11px` (`0.6875rem`) / `16px` | `600` (SemiBold) | `+0.06em` | Uppercase, `--text-secondary` |
| **Metadata / Micro-tag** | `12px` (`0.75rem`) / `16px` | `500` (Medium) | `+0.02em` | Timestamps, secondary subtitles |
| **Monospace Identifier** | `13px` (`0.8125rem`) / `18px` | `400` / `500` | `0` | ISBNs, member IDs, dates (`YYYY-MM-DD`), `₹` amounts |

---

## 5. Iconography Specification (Zero Lucide)

### Icon Library Standard

1. **Remove `lucide-react`** completely from `client/package.json` and all imports in `client/src/`.
2. **Standardize on `react-icons/tb` (Tabler Icons)** (already bundled in `react-icons ^5.7.0`) or **`react-icons/hi2` (Heroicons v2 Outline)**.
3. **Custom Institutional Emblem (`LibrariumLogo.jsx`):** A bespoke `24×24` geometric SVG emblem representing an architectural open codex/archival ledger with crisp `1.5px` strokes—never a generic library icon.

### Icon Usage Rules

- **Stroke & Sizing:** All Tabler icons use `strokeWidth={1.6}`.
  - Sidebar navigation: `18px`
  - Topbar / toolbar / buttons: `16px`
  - Table inline row actions: `15px`
  - KPI stat headers: `18px` inline beside the metric label (never inside `56×56` gradient icon boxes).
- **Color Discipline:** Icons inherit muted slate (`--text-secondary`) by default and transition to `--text-primary` on hover/active. Never wrap icons in colorful gradient squares or glowing circles.

### Icon Mapping Reference

| Semantic Concept | Prohibited (`lucide-react`) | Official Replacement (`react-icons/tb`) |
| :--- | :--- | :--- |
| Dashboard | `LayoutDashboard` | `TbLayoutGrid` |
| Books / Catalog | `BookOpen` | `TbBook2` |
| Members / Patrons | `Users`, `UserRound` | `TbUsers` |
| Borrowings / Circulation | `Repeat`, `BookMarked` | `TbArrowsExchange` |
| Fines / Ledger | `DollarSign` | `TbCurrencyRupee` / `TbReceipt` |
| Reports / Analytics | `FileBarChart`, `BarChart3`, `PieChart` | `TbReportAnalytics`, `TbChartBar`, `TbChartDonut` |
| Settings | `Settings` | `TbSettings` |
| Profile | `UserCircle` | `TbUser` |
| Search | `Search` | `TbSearch` |
| Notifications | `Bell` | `TbBell` |
| QR Code | `QrCode` | `TbQrcode` |
| View / Edit / Delete | `Eye`, `Edit`, `Trash2` | `TbEye`, `TbPencil`, `TbTrash` |
| Export / Print / Copy | `Download`, `Copy` | `TbDownload`, `TbPrinter`, `TbCopy` |
| Overdue / Warning | `AlertTriangle` | `TbAlertSquare` |
| Logout | `LogOut` | `TbLogout` |

---

## 6. Geometry, Spacing & Layout Grid

### 6.1 Border Radius Scale (No Pills)

| Element | Radius | CSS Value |
| :--- | :--- | :--- |
| Status Tags, Category Chips, Notification Counters | `rounded-[2px]` | `2px` |
| Buttons, Inputs, Selects, Pagination Items, Avatars | `rounded-[4px]` | `4px` |
| Cards, Data Tables, Dropdown Panels, Modals | `rounded-[6px]` | `6px` |
| **Prohibited** | `rounded-full`, `rounded-2xl`, `rounded-3xl` | **Never used** (except spinner border if `rounded-full` is replaced by a linear progress bar or segmented ring) |

### 6.2 Spacing & Shell Dimensions

- **Base Unit:** `4px` grid (`4, 8, 12, 16, 20, 24, 32`).
- **Sidebar (`Sidebar.jsx`):** Fixed `248px` (`w-[248px]`) on desktop, collapsible drawer on mobile (`< 1024px`).
- **Top Navbar (`Navbar.jsx`):** Fixed `56px` (`h-14`) height, `1px` bottom border, sticky top.
- **Main Content Canvas (`MainLayout.jsx`):** `padding: 24px 32px`, `max-width: 1440px` centered container so ultra-wide displays maintain readable line lengths and balanced table proportions.

---

## 7. Core Component Specifications

### 7.1 Status Indicators & Tags (Replacing Pills)

All `rounded-full` badges across `Badge.jsx`, `BookTable.jsx`, `BorrowTable.jsx`, `FineTable.jsx`, `OverdueBooks.jsx`, `BookDetailsModal.jsx`, and `BookPublic.jsx` must be replaced by **Architectural Status Tags**:

- **Geometry:** Rectangular `rounded-[2px]`, `px-2 py-0.5`, `1px solid` semantic border, `11px` uppercase or title-case medium text (`font-medium tracking-[0.03em]`), paired with a `6px × 6px` square status marker (`rounded-[1px]`).
- **Visual Example:**

  ```
  [ ■ Available ]   ->  border-[#065F46] bg-[#064E3B]/30 text-[#34D399] rounded-[2px]
  [ ■ Issued ]      ->  border-[#78350F] bg-[#451A03]/30 text-[#FBBF24] rounded-[2px]
  [ ■ Overdue ]     ->  border-[#7F1D1D] bg-[#450A0A]/30 text-[#F87171] rounded-[2px]
  [ ■ Fiction ]     ->  border-[#334155] bg-[#1E293B]    text-[#CBD5E1] rounded-[2px]
  ```

- **Notification Count Badge (`Navbar.jsx`, `NotificationDropdown.jsx`):** Rectangular counter `rounded-[2px]`, `px-1.5 py-0.5`, `text-[11px] font-mono font-semibold bg-[#DC2626] text-white`—never a circular bubble.

### 7.2 Buttons (`Button.jsx`)

- **Height & Padding:** `h-9 px-4` (`36px` standard), `h-8 px-3` (`32px` compact toolbar/table), `rounded-[4px]`, `text-[13px] font-medium`.
- **Variants:**
  - **Primary:** `bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-transparent`
  - **Secondary / Outline:** `bg-[#171E27] hover:bg-[#1D2632] text-[#F1F5F9] border border-[#334155]`
  - **Ghost / Table Icon Action:** `bg-transparent hover:bg-[#1D2632] text-[#94A3B8] hover:text-[#F1F5F9] border border-transparent hover:border-[#334155] p-1.5 rounded-[4px]`
  - **Danger:** `bg-[#991B1B] hover:bg-[#B91C1C] text-white border border-[#DC2626]/40`
- **Action Button Discipline:** In `BookTable.jsx`, `BookCard.jsx`, and `MemberTable.jsx`, replace solid primary yellow/blue/red/purple blocks (`bg-yellow-500`, `bg-purple-600`) with understated `1px`-bordered ghost icon buttons (`View`, `Edit`, `QR`, `Delete` where Delete highlights crimson only on hover).

### 7.3 Inputs, Search & Selects (`Input.jsx`)

- **Height:** `h-9` (`36px`) or `h-10` (`40px`), `rounded-[4px]`, `bg-[#0B0F14]` (inside `#11161D` surfaces) or `bg-[#171E27]`, `border border-[#232D3B] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none`.
- **Global Search (`Navbar.jsx`):** `360px` wide rectangular input with `TbSearch` icon on the left and subtle keyboard hint (`/` or `Ctrl K`) in `11px` monospace on the right. Dropdown results panel uses `rounded-[6px]`, `1px` border, flat `#11161D` surface, and square `28×28` entity-type icon containers (`rounded-[4px]`), never `rounded-full`.

### 7.4 KPI Stat Cards (`StatsGrid.jsx`, `BookStats.jsx`, `FineStats.jsx`, `ReportStats.jsx`)

- **Layout:** Flat horizontal grid (`grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4`).
- **Structure:** `bg-[#11161D] border border-[#232D3B] rounded-[6px] p-5` (no `hover:scale-105`, no blurred orbs, no gradient icon squares).
- **Content Hierarchy:**
  - Top row: Uppercase `11px` tracking-wide label (`TOTAL HOLDINGS`, `ACTIVE MEMBERS`, `ISSUED VOLUMES`, `OVERDUE RETURNS`) on the left + `18px` muted `Tb*` icon on the right.
  - Middle row: `28px` `font-semibold tabular-nums` value.
  - Bottom row: Subtle `12px` contextual caption (e.g., `+12% vs last month` or `₹5.00/day penalty rate`) separated cleanly.
  - Overdue KPI card uses a `2px` top or left crimson accent rule (`border-l-2 border-l-[#DC2626]`) rather than a pink/red gradient.

### 7.5 Data Tables (`BookTable`, `MemberTable`, `BorrowTable`, `FineTable`, `ReportTable`)

- **Container:** `bg-[#11161D] border border-[#232D3B] rounded-[6px] overflow-x-auto`.
- **Header (`thead`):** `bg-[#171E27] border-b border-[#232D3B]`, `h-10`, `11px uppercase tracking-[0.06em] font-semibold text-[#94A3B8]`.
- **Rows (`tbody tr`):** `border-b border-[#232D3B]/70 last:border-b-0 hover:bg-[#171E27]/70 transition-colors`.
- **Row Height & Padding:** `px-4 py-3`, `14px` text.
- **Book Covers in Table:** Crisp `36×48px` (`w-9 h-12`) `rounded-[2px]` thumbnail with `1px` border (`border-[#334155]`), eliminating oversized `w-16 h-20` thumbnails that bloat row height.
- **Numeric & Date Columns:** Right- or center-aligned with `font-mono text-[13px] tabular-nums` (`ISBN`, `Year`, `Stock 4/10`, `Issue Date`, `Due Date`, `Late Days`, `₹ Fine`).

### 7.6 Modals & Confirmation Dialogs

- **Overlay:** `bg-black/75` (clean dark scrim; avoid heavy `backdrop-blur` performance tax unless subtle `backdrop-blur-[2px]`).
- **Dialog Surface:** `bg-[#11161D] border border-[#334155] rounded-[6px] shadow-xl`.
- **Header:** `px-6 py-4 border-b border-[#232D3B]` with title (`16px font-semibold`), optional monospace record ID, and crisp `TbX` close button.
- **SweetAlert2 Styling:** Override default SweetAlert2 rounded popups via global theme CSS (`background: #11161D`, `color: #F1F5F9`, `border: 1px solid #334155`, `border-radius: 6px`, rectangular `4px` confirm/cancel buttons using `#2563EB` and `#DC2626`).

### 7.7 Sidebar & Navigation (`Sidebar.jsx`)

- **Header:** Compact `56px` masthead matching the topbar height (`h-14 border-b border-[#232D3B]`), displaying the custom geometric `LibrariumLogo` SVG + `LIBRARIUM` wordmark (`font-serif font-semibold tracking-tight`) + subtitle `Operations Console`.
- **Section Grouping:** Group the 8 routes logically into two labeled sections (`11px uppercase tracking-[0.08em] text-[#64748B]`):
  - **Operations:** `Dashboard`, `Books`, `Members`, `Borrowings`, `Fines`, `Reports`
  - **Administration:** `Settings`, `Profile`
- **Active Nav Item:** `bg-[#171E27] text-[#F1F5F9] border-l-2 border-[#2563EB] rounded-[4px]`—never a bright solid cyan pill block (`bg-cyan-600 rounded-xl`).
- **User / Logout Footer:** Displays authenticated user role (`Admin` / `Student` from `AuthContext`) and a clean `Sign Out` button (`hover:text-[#F87171] hover:bg-[#450A0A]/30`).

---

## 8. Page-by-Page Architectural Blueprint

### 8.1 Authentication (`/`) — `Login.jsx` & `LoginForm.jsx`

- **Current Issue:** Uses a flashy `from-cyan-600 via-blue-600 to-indigo-700` gradient panel, `📚` emoji, `✔` checkmarks, and inaccurate *"AI Powered"* text.
- **Official Redesign:**
  - **Split Institutional Layout (`max-w-[1040px]`, `rounded-[6px]`, `border border-[#232D3B]`):**
    - **Left Panel (Matte Archival Panel `#0E131B`):** Subtle `1px` architectural grid background (`background-size: 32px 32px` at `3%` opacity), `LibrariumLogo` crest, institutional serif title *"Librarium"*, subtitle *"Institutional Library Operations & Circulation Ledger"*, and a structured 4-row capability specification list with crisp `1px` dividers (Catalog & Inventory Control, Patron Registry, Circulation & Fine Ledger, Audit Reporting).
    - **Right Panel (`#11161D`):** Clean credential form (`Email Address`, `Password`, role-aware sign-in feedback, `Sign In` primary button `rounded-[4px]`). Footer note showing institutional access policy.

### 8.2 Operations Dashboard (`/dashboard`) — `Dashboard.jsx`

- **Header (`DashboardHeader.jsx`):** Remove `Sparkles` icon and `👋` emoji. Replace with left-aligned page title (`Operations Overview`), concise operational subtext, and a clean right-aligned date stamp (`font-mono text-[12px] text-[#94A3B8]`) + quick-export or issue shortcut.
- **Row 1 — Metric Strip (`StatsGrid.jsx`):** 4 equal KPI cards (`Total Holdings`, `Registered Members`, `Active Borrowings`, `Overdue Returns`).
- **Row 2 — Analytical Ledger (`AnalyticsGrid.jsx`):**
  - Left (`BorrowChart.jsx`): Monthly Borrowings bar chart (`#2563EB` bars, `2px` top radius, tabular Y-axis).
  - Right (`CategoryChart.jsx`): Catalog by Category donut chart (`CHART_PALETTE`, no purple icon box).
- **Row 3 — Operational Queues:**
  - `RecentBooks`, `RecentMembers`, `RecentBorrowings` rendered as compact `5`-row ledger lists with `1px` row dividers, rectangular status tags, and direct `View All →` links.
  - `QuickActions`: Compact `3`-item command list (`Register New Book`, `Enroll Member`, `Issue Circulation`) using clean `1px`-bordered rows (`rounded-[4px]`) instead of oversized `p-5` glowing tiles.
- **Row 4 — Attention & Demand:**
  - `MostBorrowedBooks` (horizontal progress bars with `h-1.5 rounded-[1px]` tracks) and `OverdueBooks` (sorted by `overdueDays` descending with crimson rectangular day-count tags).

### 8.3 Catalog & Books (`/books`, `/add-book`, `/books/edit/:id`)

- **Header & View Switcher:** Title `Catalog Holdings` on left; segmented view toggle (`Table` | `Grid` inside a shared `1px` bordered container `rounded-[4px]`, no emojis) + `Export Excel`, `Export PDF`, `+ Add Book` buttons on right.
- **Filter Toolbar:** Search input (`Title, Author, ISBN, Category...`), Category `<select>`, Sort `<select>` aligned in a single `h-9` toolbar row.
- **Table View (`BookTable.jsx`):** Columns: `Cover` (compact `36×48px`), `Title & Author`, `Category` (neutral rectangular tag), `ISBN` (`font-mono`), `Year` (`font-mono`), `Available / Total` (`tabular-nums`), `Status` (rectangular tag), `Actions` (`Eye`, `Pencil`, `QrCode`, `Trash` ghost icon buttons).
- **Grid View (`BookCard.jsx`):** Clean `3:4` cover frame (`bg-[#0B0F14]`), `1px` divider, title, author, monospace ISBN, stock count, and uniform 4-column action footer (`View`, `Edit`, `QR`, `Delete`—removing `bg-purple-600` on the QR button).
- **QR Code Modal (`BookQRModal.jsx`):** Crisp white `#FFFFFF` QR plate inside a `rounded-[4px]` frame, book title & ISBN metadata, `Copy Public URL` and `Download PNG` buttons.

### 8.4 Public Catalog Holding View (`/book/:id`) — `BookPublic.jsx`

- **Purpose:** Publicly accessible landing page when scanning a book's QR code (`http://<host>/book/:id`).
- **Official Redesign:** Editorial monograph layout on `--bg-canvas` with institutional header bar (*"Librarium Public Catalog Record"*), `2:3` book cover on the left, `IBM Plex Serif` book title on the right, structured metadata key-value table (`Author`, `Category`, `ISBN-13`, `Publication Year`, `Copies Available`), and rectangular availability status banner (`Available for Circulation` / `Currently Checked Out`).

### 8.5 Members Registry (`/members`, `/add-member`, `/members/edit/:id`)

- **Table (`MemberTable.jsx`):** Clean columns: `Full Name`, `Email`, `Phone` (`font-mono`), `Membership Tier` (rectangular neutral tag: `Student`, `Faculty`, `Standard`, etc.), `Join Date` (`font-mono YYYY-MM-DD`), `Actions`.
- **Modals/Forms (`MemberModal.jsx`, `MemberForm.jsx`):** Two-column structured form grid with explicit `12px` field labels (`Full Name`, `Email Address`, `Phone Number`, `Membership Type`, `Join Date`, `Mailing Address`).

### 8.6 Circulation / Borrowings (`/borrowings`, `/issue-book`)

- **Table (`BorrowTable.jsx`):** Columns: `Book Title`, `Member`, `Issue Date` (`font-mono`), `Due Date` (`font-mono`), `Status` (`Issued` amber tag / `Returned` emerald tag), `Action` (`Mark Returned` outline button or `Returned` muted checkmark label without emoji).
- **Issue Modal (`BorrowForm.jsx`):** Searchable `react-select` dropdowns for `Member` and `Available Book`, styled to match `--bg-elevated`, `--border-strong`, and `4px` radius (overriding `react-select`'s default bright white/blue styles).

### 8.7 Fine Ledger (`/fines`)

- **Summary Strip (`FineStats.jsx`):** 4 KPI cards (`Total Assessed`, `Pending Collection`, `Collected`, `Overdue Loans`) using `₹` (`en-IN` formatting, `tabular-nums`).
- **Ledger Table (`FineTable.jsx`):** Columns: `Book Title`, `Member`, `Late Days` (`font-mono`), `Assessed Fine` (`₹` right-aligned `font-mono`), `Status` (`Pending` amber tag / `Paid` emerald tag), `Action` (`Record Payment` button).

### 8.8 Reports & Analytics (`/reports`)

- **Toolbar (`ExportButtons.jsx`):** `Export Excel` (secondary outline with `TbFileSpreadsheet`), `Export PDF` (secondary outline with `TbFileTypePdf`), `Print Report` (`TbPrinter`), plus `ReportFilters.jsx` aligned cleanly.
- **Print Stylesheet (`@media print`):** Hide `Sidebar`, `Navbar`, and interactive buttons; render white background with `#0F172A` ink and `1px` black table rules for official paper output.

### 8.9 System Settings, Profile, Notifications & Activity

- **Settings (`/settings`):** Structured two-section form card (`Institution Details`: Library Name, Email, Phone, Address; `Circulation Policy`: Borrow Window Days, Daily Fine Rate `₹`, Max Concurrent Books).
- **Profile (`/profile`):** Replace `w-24 h-24 rounded-full bg-cyan-600` avatar with a crisp `64×64` `rounded-[4px]` monogram tile (`bg-[#171E27] border border-[#334155] font-mono`), role tag (`Administrator` / `Student`), and editable contact fields.
- **Notifications & Activity (`NotificationDropdown.jsx`, `ActivityCard.jsx`):** Compact `360px` popover (`rounded-[6px] border-[#334155]`) with square `6px × 6px` unread indicators (`rounded-[1px]`), timestamps, `Mark all read`, and `Clear` controls.

---

## 9. Codebase Refactoring & Migration Map

The following audit maps existing files in `client/src/` to required updates for full `DESIGN.md` compliance:

| Area | Files to Update | Required Changes |
| :--- | :--- | :--- |
| **Dependencies & Theme** | `client/package.json`, `client/index.html`, `client/src/index.css` | Uninstall `lucide-react`; load `IBM Plex Sans`, `IBM Plex Serif`, `IBM Plex Mono`; define CSS custom properties & SweetAlert2/print rules; set page title to `Librarium — Library Operations`. |
| **Brand & App Shell** | `Sidebar.jsx`, `Navbar.jsx`, `MainLayout.jsx`, `ThemeToggle.jsx` | Replace `lucide-react` with `react-icons/tb`; add custom SVG `LibrariumLogo`; change `rounded-xl`/`rounded-full` avatars and counters to `rounded-[4px]`/`rounded-[2px]`; switch active nav item to left-accented `#171E27` row. |
| **Login & Public** | `Login.jsx`, `LoginForm.jsx`, `BookPublic.jsx` | Remove `from-cyan-600 via-blue-600 to-indigo-700` gradient, emojis, and *"AI Powered"* text; replace `rounded-full` status pills on `BookPublic.jsx` with rectangular status tags. |
| **Dashboard** | `DashboardHeader.jsx`, `StatsGrid.jsx`, `AnalyticsGrid.jsx`, `BorrowChart.jsx`, `CategoryChart.jsx`, `QuickActions.jsx`, `RecentBooks.jsx`, `RecentMembers.jsx`, `RecentBorrowings.jsx`, `MostBorrowedBooks.jsx`, `OverdueBooks.jsx` | Remove `lucide-react`, gradient orbs (`blur-2xl`), purple icon box (`CategoryChart.jsx`), purple/pink pie slices, and `rounded-full` badges/bars; replace `👋` emoji and `Sparkles`. |
| **Catalog & Books** | `Books.jsx`, `BookTable.jsx`, `BookCard.jsx`, `BookDetailsModal.jsx`, `BookQRModal.jsx`, `BookStats.jsx`, `BookSearch.jsx` | Remove emojis (`📋`, `🗂`, `🔍`, `📚`); remove `bg-purple-600` on QR button in `BookCard.jsx`; replace `rounded-full` category/status pills with rectangular tags; swap `lucide-react` for `react-icons/tb`. |
| **Circulation & Fines** | `BorrowTable.jsx`, `FineTable.jsx`, `FineStats.jsx`, `BorrowForm.jsx` | Replace `rounded-full` status pills with rectangular tags; enforce `tabular-nums` and `font-mono` for dates and `₹` amounts; remove `✓` emoji-style text in favor of `TbCheck`. |
| **Common & Notifications** | `Badge.jsx`, `Button.jsx`, `Card.jsx`, `Input.jsx`, `Loader.jsx`, `NotificationDropdown.jsx`, `NotificationItem.jsx`, `ActivityCard.jsx`, `ActivityItem.jsx`, `Profile.jsx`, `Settings.jsx` | Convert `Badge.jsx` from `rounded-full` pill to rectangular status tag; normalize radii to `2px`/`4px`/`6px`; replace circular profile/unread dots with square/rectangular tokens; replace `lucide-react` with `react-icons/tb`. |

---

## 10. Verification Checklist

Before any UI pull request is merged, verify:

- [ ] `lucide-react` has zero imports across `client/src/` and is absent from `client/package.json`.
- [ ] Zero occurrences of `purple-`, `indigo-`, `violet-`, `pink-`, `#8B5CF6`, `#EC4899`, or `bg-gradient-to-` in `client/src/`.
- [ ] Zero occurrences of `rounded-full` for badges, tags, buttons, inputs, or notification pills.
- [ ] Zero emojis in navigation, headers, buttons, table statuses, or input placeholders.
- [ ] All numeric metrics, ISBNs, dates, and `₹` fine amounts render with `tabular-nums` alignment.
- [ ] Both Dark (`#0B0F14`) and Light (`#F8FAFC`) themes pass WCAG AA contrast (`>= 4.5:1` for body text).
