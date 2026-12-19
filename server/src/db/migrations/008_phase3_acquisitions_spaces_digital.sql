-- Librarium Phase 3: Acquisitions/POs/GRNs, Serials, Study Spaces, Equipment, Events, Reading Lists & Digital Assets

-- 1. Vendors & Budgets
CREATE TABLE IF NOT EXISTS vendors (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  contact_person VARCHAR(120) NULL,
  email VARCHAR(190) NULL,
  phone VARCHAR(30) NULL,
  discount_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  lead_time_days SMALLINT UNSIGNED NOT NULL DEFAULT 14,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_vendors_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS budgets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  fiscal_year VARCHAR(16) NOT NULL,
  department VARCHAR(100) NOT NULL,
  fund_code VARCHAR(40) NOT NULL,
  allocated_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
  encumbered_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
  spent_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_budgets_fund_year (fiscal_year, fund_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Purchase Orders & Line Items
CREATE TABLE IF NOT EXISTS purchase_orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  po_number VARCHAR(40) NOT NULL,
  vendor_id BIGINT UNSIGNED NOT NULL,
  budget_id BIGINT UNSIGNED NULL,
  branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('DRAFT','APPROVED','SENT','PARTIALLY_RECEIVED','RECEIVED','CLOSED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
  total_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
  ordered_by_user_id INT NULL,
  approved_by_user_id INT NULL,
  notes VARCHAR(500) NULL,
  ordered_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_po_number (po_number),
  KEY idx_po_status (status, vendor_id),
  CONSTRAINT fk_po_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (id) ON DELETE RESTRICT,
  CONSTRAINT fk_po_budget FOREIGN KEY (budget_id) REFERENCES budgets (id) ON DELETE SET NULL,
  CONSTRAINT fk_po_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_po_ordered_by FOREIGN KEY (ordered_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_po_approved_by FOREIGN KEY (approved_by_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  po_id BIGINT UNSIGNED NOT NULL,
  book_id INT NOT NULL,
  acquisition_request_id BIGINT UNSIGNED NULL,
  quantity_ordered INT UNSIGNED NOT NULL,
  quantity_received INT UNSIGNED NOT NULL DEFAULT 0,
  unit_cost_paise INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_poi_po (po_id),
  CONSTRAINT fk_poi_po FOREIGN KEY (po_id) REFERENCES purchase_orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_poi_book FOREIGN KEY (book_id) REFERENCES books (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Serials / Periodicals Management
CREATE TABLE IF NOT EXISTS serial_subscriptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  issn VARCHAR(20) NULL,
  title VARCHAR(200) NOT NULL,
  publisher VARCHAR(150) NULL,
  vendor_id BIGINT UNSIGNED NULL,
  branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  frequency ENUM('DAILY','WEEKLY','MONTHLY','QUARTERLY','ANNUAL') NOT NULL DEFAULT 'MONTHLY',
  status ENUM('ACTIVE','PAUSED','EXPIRED','CANCELLED') NOT NULL DEFAULT 'ACTIVE',
  renewal_date DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_serial_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (id) ON DELETE SET NULL,
  CONSTRAINT fk_serial_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS serial_issues (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subscription_id BIGINT UNSIGNED NOT NULL,
  volume_no VARCHAR(30) NULL,
  issue_no VARCHAR(30) NOT NULL,
  expected_date DATE NULL,
  received_date DATE NULL,
  status ENUM('EXPECTED','RECEIVED','MISSING','CLAIMED') NOT NULL DEFAULT 'EXPECTED',
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_serial_issues_sub (subscription_id, status),
  CONSTRAINT fk_serial_issue_sub FOREIGN KEY (subscription_id) REFERENCES serial_subscriptions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Study Spaces & Seat/Room Bookings
CREATE TABLE IF NOT EXISTS study_spaces (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(120) NOT NULL,
  space_type ENUM('STUDY_ROOM','READING_DESK','MEDIA_POD') NOT NULL DEFAULT 'STUDY_ROOM',
  capacity SMALLINT UNSIGNED NOT NULL DEFAULT 4,
  floor_location VARCHAR(80) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_study_spaces_code (code),
  CONSTRAINT fk_spaces_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS space_bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  space_id BIGINT UNSIGNED NOT NULL,
  member_id INT NOT NULL,
  booking_date DATE NOT NULL,
  start_time CHAR(5) NOT NULL,
  end_time CHAR(5) NOT NULL,
  status ENUM('CONFIRMED','CHECKED_IN','COMPLETED','CANCELLED','NO_SHOW') NOT NULL DEFAULT 'CONFIRMED',
  purpose VARCHAR(255) NULL,
  checked_in_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_space_bookings_slot (space_id, booking_date, status),
  CONSTRAINT fk_sb_space FOREIGN KEY (space_id) REFERENCES study_spaces (id) ON DELETE RESTRICT,
  CONSTRAINT fk_sb_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Equipment / AV Lending
CREATE TABLE IF NOT EXISTS equipment_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  asset_tag VARCHAR(40) NOT NULL,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(80) NOT NULL,
  condition_grade ENUM('NEW','GOOD','FAIR','DAMAGED') NOT NULL DEFAULT 'GOOD',
  status ENUM('AVAILABLE','ISSUED','MAINTENANCE','RETIRED') NOT NULL DEFAULT 'AVAILABLE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_equipment_asset_tag (asset_tag),
  CONSTRAINT fk_equip_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS equipment_loans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  equipment_id BIGINT UNSIGNED NOT NULL,
  member_id INT NOT NULL,
  issued_by_user_id INT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  due_at DATETIME NOT NULL,
  returned_at DATETIME NULL,
  status ENUM('ISSUED','RETURNED') NOT NULL DEFAULT 'ISSUED',
  notes VARCHAR(255) NULL,
  PRIMARY KEY (id),
  KEY idx_equip_loans_status (equipment_id, status),
  CONSTRAINT fk_el_equip FOREIGN KEY (equipment_id) REFERENCES equipment_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_el_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE RESTRICT,
  CONSTRAINT fk_el_issued_by FOREIGN KEY (issued_by_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Digital Library Assets (Signed URLs)
CREATE TABLE IF NOT EXISTS digital_assets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  format ENUM('PDF','EPUB','AUDIO','LINK') NOT NULL DEFAULT 'PDF',
  storage_key VARCHAR(255) NULL,
  external_url VARCHAR(500) NULL,
  max_concurrent_seats SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_digital_book (book_id),
  CONSTRAINT fk_digital_book FOREIGN KEY (book_id) REFERENCES books (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Course Reading Lists & Library Events
CREATE TABLE IF NOT EXISTS reading_lists (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(180) NOT NULL,
  department VARCHAR(100) NULL,
  semester VARCHAR(40) NULL,
  course_code VARCHAR(30) NULL,
  created_by_user_id INT NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_rl_user FOREIGN KEY (created_by_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reading_list_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  list_id BIGINT UNSIGNED NOT NULL,
  book_id INT NOT NULL,
  notes VARCHAR(255) NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rli_list_book (list_id, book_id),
  CONSTRAINT fk_rli_list FOREIGN KEY (list_id) REFERENCES reading_lists (id) ON DELETE CASCADE,
  CONSTRAINT fk_rli_book FOREIGN KEY (book_id) REFERENCES books (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS library_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  title VARCHAR(180) NOT NULL,
  event_type VARCHAR(60) NOT NULL DEFAULT 'WORKSHOP',
  speaker VARCHAR(120) NULL,
  event_date DATE NOT NULL,
  start_time CHAR(5) NOT NULL,
  end_time CHAR(5) NOT NULL,
  location VARCHAR(120) NULL,
  capacity SMALLINT UNSIGNED NOT NULL DEFAULT 40,
  status ENUM('SCHEDULED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  description TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_events_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS event_registrations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id BIGINT UNSIGNED NOT NULL,
  member_id INT NOT NULL,
  status ENUM('REGISTERED','WAITLISTED','ATTENDED','CANCELLED') NOT NULL DEFAULT 'REGISTERED',
  registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_event_member (event_id, member_id),
  CONSTRAINT fk_er_event FOREIGN KEY (event_id) REFERENCES library_events (id) ON DELETE CASCADE,
  CONSTRAINT fk_er_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
