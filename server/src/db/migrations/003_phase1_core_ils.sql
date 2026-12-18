-- Librarium Phase 1 Core ILS Schema (MySQL 8+ InnoDB, utf8mb4_unicode_ci)
-- Note: Alterations to pre-existing tables (`users`, `books`, `members`, `borrowings`, `notifications`)
-- are applied idempotently by `server/src/db/migrate.js` via INFORMATION_SCHEMA checks.

-- 1. Branches
CREATE TABLE IF NOT EXISTS branches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(190) NULL,
  phone VARCHAR(30) NULL,
  address TEXT NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_branches_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Membership Tiers
CREATE TABLE IF NOT EXISTS membership_tiers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(80) NOT NULL,
  max_active_loans TINYINT UNSIGNED NOT NULL DEFAULT 3,
  max_reservations TINYINT UNSIGNED NOT NULL DEFAULT 3,
  loan_days SMALLINT UNSIGNED NOT NULL DEFAULT 14,
  max_renewals TINYINT UNSIGNED NOT NULL DEFAULT 2,
  grace_days TINYINT UNSIGNED NOT NULL DEFAULT 0,
  fine_per_day_paise INT UNSIGNED NOT NULL DEFAULT 500,
  max_fine_cap_paise INT UNSIGNED NOT NULL DEFAULT 50000,
  annual_fee_paise INT UNSIGNED NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_membership_tiers_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Dynamic RBAC (Roles & Permissions)
CREATE TABLE IF NOT EXISTS roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_permissions_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  KEY idx_rp_permission (permission_id),
  CONSTRAINT fk_rp_role
    FOREIGN KEY (role_id) REFERENCES roles (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_rp_permission
    FOREIGN KEY (permission_id) REFERENCES permissions (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_roles (
  user_id INT NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, role_id),
  KEY idx_ur_role (role_id),
  CONSTRAINT fk_ur_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_ur_role
    FOREIGN KEY (role_id) REFERENCES roles (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Refresh Tokens (Rotating Token Families)
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  family_id CHAR(26) NOT NULL,
  user_agent VARCHAR(255) NULL,
  ip_address VARCHAR(45) NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_tokens_hash (token_hash),
  KEY idx_rt_user (user_id),
  KEY idx_rt_family (family_id),
  CONSTRAINT fk_refresh_tokens_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Physical Book Copies (Barcodes & Shelf Inventory)
CREATE TABLE IF NOT EXISTS book_copies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id INT NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  barcode VARCHAR(64) NOT NULL,
  shelf_location VARCHAR(80) NULL,
  condition_grade ENUM('NEW','GOOD','FAIR','DAMAGED','LOST','WITHDRAWN') NOT NULL DEFAULT 'GOOD',
  status ENUM('AVAILABLE','ISSUED','RESERVED','IN_TRANSIT','MAINTENANCE','LOST','WITHDRAWN') NOT NULL DEFAULT 'AVAILABLE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_book_copies_barcode (barcode),
  KEY idx_copy_book_branch_status (book_id, branch_id, status),
  CONSTRAINT fk_book_copies_book
    FOREIGN KEY (book_id) REFERENCES books (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_book_copies_branch
    FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Holidays Calendar
CREATE TABLE IF NOT EXISTS holidays (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  branch_id BIGINT UNSIGNED NULL,
  holiday_date DATE NOT NULL,
  name VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_branch_date (branch_id, holiday_date),
  CONSTRAINT fk_holidays_branch
    FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Waitlist Reservations / Holds
CREATE TABLE IF NOT EXISTS reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id INT NOT NULL,
  member_id INT NOT NULL,
  pickup_branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  assigned_copy_id BIGINT UNSIGNED NULL,
  queue_position INT UNSIGNED NOT NULL,
  status ENUM('QUEUED','READY','FULFILLED','EXPIRED','CANCELLED') NOT NULL DEFAULT 'QUEUED',
  ready_at DATETIME NULL,
  expires_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_res_book_status (book_id, status, queue_position),
  KEY idx_res_member_status (member_id, status),
  CONSTRAINT fk_reservations_book
    FOREIGN KEY (book_id) REFERENCES books (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_reservations_member
    FOREIGN KEY (member_id) REFERENCES members (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_reservations_branch
    FOREIGN KEY (pickup_branch_id) REFERENCES branches (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_reservations_copy
    FOREIGN KEY (assigned_copy_id) REFERENCES book_copies (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Decoupled Financial Ledger (Integer Paise)
CREATE TABLE IF NOT EXISTS fines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id INT NOT NULL,
  borrowing_id INT NULL,
  fine_type ENUM('LATE_RETURN','DAMAGE','LOST_ITEM','MEMBERSHIP_FEE','CARD_REISSUE','MANUAL') NOT NULL DEFAULT 'LATE_RETURN',
  assessed_paise INT UNSIGNED NOT NULL,
  paid_paise INT UNSIGNED NOT NULL DEFAULT 0,
  waived_paise INT UNSIGNED NOT NULL DEFAULT 0,
  late_days SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('PENDING','PARTIAL','PAID','WAIVED') NOT NULL DEFAULT 'PENDING',
  waived_by_user_id INT NULL,
  waiver_reason VARCHAR(255) NULL,
  finalized_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_fines_member_status (member_id, status),
  KEY idx_fines_borrowing (borrowing_id),
  CONSTRAINT fk_fines_member
    FOREIGN KEY (member_id) REFERENCES members (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_fines_borrowing
    FOREIGN KEY (borrowing_id) REFERENCES borrowings (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_fines_waived_by
    FOREIGN KEY (waived_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  receipt_no VARCHAR(40) NOT NULL,
  member_id INT NOT NULL,
  amount_paise INT UNSIGNED NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  method ENUM('CASH','UPI','CARD','BANK_TRANSFER','ONLINE_GATEWAY') NOT NULL,
  gateway_name VARCHAR(40) NULL,
  gateway_order_id VARCHAR(100) NULL,
  gateway_payment_id VARCHAR(100) NULL,
  status ENUM('INITIATED','SUCCEEDED','FAILED','REFUNDED') NOT NULL DEFAULT 'SUCCEEDED',
  collected_by_user_id INT NULL,
  paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_receipt_no (receipt_no),
  UNIQUE KEY uq_payments_gateway_payment_id (gateway_payment_id),
  KEY idx_payments_member (member_id),
  CONSTRAINT fk_payments_member
    FOREIGN KEY (member_id) REFERENCES members (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_payments_collected_by
    FOREIGN KEY (collected_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_allocations (
  payment_id BIGINT UNSIGNED NOT NULL,
  fine_id BIGINT UNSIGNED NOT NULL,
  allocated_paise INT UNSIGNED NOT NULL,
  PRIMARY KEY (payment_id, fine_id),
  KEY idx_pa_fine (fine_id),
  CONSTRAINT fk_pa_payment
    FOREIGN KEY (payment_id) REFERENCES payments (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_pa_fine
    FOREIGN KEY (fine_id) REFERENCES fines (id)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Immutable Append-Only Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_user_id BIGINT UNSIGNED NULL,
  actor_role VARCHAR(40) NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  before_json JSON NULL,
  after_json JSON NULL,
  ip_address VARCHAR(45) NULL,
  request_id VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_entity (entity_type, entity_id),
  KEY idx_audit_actor (actor_user_id, created_at),
  KEY idx_audit_action (action, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Patron Acquisition Requests & Upvotes
CREATE TABLE IF NOT EXISTS acquisition_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(300) NOT NULL,
  author VARCHAR(255) NOT NULL,
  isbn VARCHAR(32) NULL,
  category VARCHAR(120) NULL,
  requested_by_user_id INT NULL,
  reason TEXT NULL,
  upvotes INT NOT NULL DEFAULT 0,
  status ENUM('SUBMITTED','UNDER_REVIEW','APPROVED','ORDERED','RECEIVED','DECLINED') NOT NULL DEFAULT 'SUBMITTED',
  review_notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_acq_status_upvotes (status, upvotes),
  KEY idx_acq_user (requested_by_user_id),
  CONSTRAINT fk_acq_req_user
    FOREIGN KEY (requested_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS acquisition_votes (
  request_id BIGINT UNSIGNED NOT NULL,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (request_id, user_id),
  KEY idx_acq_votes_user (user_id),
  CONSTRAINT fk_acq_votes_request
    FOREIGN KEY (request_id) REFERENCES acquisition_requests (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_acq_votes_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Moderated Patron Book Reviews
CREATE TABLE IF NOT EXISTS book_reviews (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id INT NOT NULL,
  user_id INT NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  review_text TEXT NULL,
  status ENUM('PUBLISHED','HIDDEN') NOT NULL DEFAULT 'PUBLISHED',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_book_reviews_book_status (book_id, status),
  KEY idx_book_reviews_user (user_id),
  CONSTRAINT fk_book_reviews_book
    FOREIGN KEY (book_id) REFERENCES books (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_book_reviews_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Institutional Announcements / Notices Banner
CREATE TABLE IF NOT EXISTS announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  severity ENUM('INFO','WARNING','CRITICAL') NOT NULL DEFAULT 'INFO',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_by_user_id INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_announcements_active_window (is_active, starts_at, ends_at),
  CONSTRAINT fk_announcements_user
    FOREIGN KEY (created_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Physical Inventory Stocktake Audits
CREATE TABLE IF NOT EXISTS inventory_audits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  title VARCHAR(200) NOT NULL,
  scope_category VARCHAR(120) NULL,
  status ENUM('IN_PROGRESS','COMPLETED') NOT NULL DEFAULT 'IN_PROGRESS',
  started_by_user_id INT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_inv_audits_branch_status (branch_id, status),
  CONSTRAINT fk_inv_audits_branch
    FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_inv_audits_user
    FOREIGN KEY (started_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_audit_scans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  audit_id BIGINT UNSIGNED NOT NULL,
  copy_id BIGINT UNSIGNED NULL,
  scanned_barcode VARCHAR(64) NOT NULL,
  discrepancy_status ENUM('FOUND','MISPLACED','UNEXPECTED') NOT NULL DEFAULT 'FOUND',
  scanned_by_user_id INT NULL,
  scanned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_inv_scans_audit (audit_id, discrepancy_status),
  KEY idx_inv_scans_copy (copy_id),
  CONSTRAINT fk_inv_scans_audit
    FOREIGN KEY (audit_id) REFERENCES inventory_audits (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_inv_scans_copy
    FOREIGN KEY (copy_id) REFERENCES book_copies (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_inv_scans_user
    FOREIGN KEY (scanned_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Acquisitions / Book Suggestions & Votes
CREATE TABLE IF NOT EXISTS acquisition_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  author VARCHAR(255) NOT NULL,
  isbn VARCHAR(32) NULL,
  category VARCHAR(120) NULL,
  requested_by_user_id INT NOT NULL,
  reason TEXT NULL,
  upvotes INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('SUBMITTED','UNDER_REVIEW','APPROVED','ORDERED','RECEIVED','DECLINED') NOT NULL DEFAULT 'SUBMITTED',
  review_notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_acq_status (status, created_at),
  KEY idx_acq_user (requested_by_user_id),
  CONSTRAINT fk_acq_req_user
    FOREIGN KEY (requested_by_user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS acquisition_votes (
  request_id BIGINT UNSIGNED NOT NULL,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (request_id, user_id),
  CONSTRAINT fk_acq_vote_req
    FOREIGN KEY (request_id) REFERENCES acquisition_requests (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_acq_vote_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Book Reviews & Ratings
CREATE TABLE IF NOT EXISTS book_reviews (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id INT NOT NULL,
  user_id INT NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  review_text TEXT NULL,
  status ENUM('PUBLISHED','HIDDEN') NOT NULL DEFAULT 'PUBLISHED',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reviews_book_status (book_id, status, created_at),
  KEY idx_reviews_user (user_id),
  CONSTRAINT fk_reviews_book
    FOREIGN KEY (book_id) REFERENCES books (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_reviews_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Institutional Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  severity ENUM('INFO','WARNING','CRITICAL') NOT NULL DEFAULT 'INFO',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_by_user_id INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_announcements_active (is_active, starts_at, ends_at),
  CONSTRAINT fk_announcements_user
    FOREIGN KEY (created_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Physical Inventory Stocktake Audits
CREATE TABLE IF NOT EXISTS inventory_audits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  branch_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  title VARCHAR(200) NOT NULL,
  scope_category VARCHAR(120) NULL,
  status ENUM('IN_PROGRESS','COMPLETED') NOT NULL DEFAULT 'IN_PROGRESS',
  started_by_user_id INT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_audits_branch_status (branch_id, status),
  CONSTRAINT fk_audits_branch
    FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_audits_user
    FOREIGN KEY (started_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_audit_scans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  audit_id BIGINT UNSIGNED NOT NULL,
  copy_id BIGINT UNSIGNED NULL,
  scanned_barcode VARCHAR(64) NOT NULL,
  discrepancy_status ENUM('FOUND','MISPLACED','UNEXPECTED') NOT NULL DEFAULT 'FOUND',
  scanned_by_user_id INT NULL,
  scanned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_scans_audit (audit_id, discrepancy_status),
  KEY idx_audit_scans_barcode (scanned_barcode),
  CONSTRAINT fk_audit_scans_audit
    FOREIGN KEY (audit_id) REFERENCES inventory_audits (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_audit_scans_copy
    FOREIGN KEY (copy_id) REFERENCES book_copies (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_audit_scans_user
    FOREIGN KEY (scanned_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
