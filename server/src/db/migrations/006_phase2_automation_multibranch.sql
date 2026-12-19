-- Librarium Phase 2: Multi-Branch Transfers & Automation Engine (MySQL 8+ InnoDB)

-- 1. Inter-Branch Copy Transfers
CREATE TABLE IF NOT EXISTS interlibrary_transfers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  transfer_code VARCHAR(32) NOT NULL,
  copy_id BIGINT UNSIGNED NOT NULL,
  book_id INT NOT NULL,
  from_branch_id BIGINT UNSIGNED NOT NULL,
  to_branch_id BIGINT UNSIGNED NOT NULL,
  requested_by_user_id INT NULL,
  dispatched_by_user_id INT NULL,
  received_by_user_id INT NULL,
  status ENUM('REQUESTED','DISPATCHED','IN_TRANSIT','RECEIVED','CANCELLED') NOT NULL DEFAULT 'REQUESTED',
  reason VARCHAR(255) NULL,
  tracking_note VARCHAR(500) NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  dispatched_at DATETIME NULL,
  received_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_transfers_code (transfer_code),
  KEY idx_transfers_status (status, to_branch_id),
  KEY idx_transfers_copy (copy_id),
  CONSTRAINT fk_transfers_copy
    FOREIGN KEY (copy_id) REFERENCES book_copies (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_transfers_book
    FOREIGN KEY (book_id) REFERENCES books (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_transfers_from_branch
    FOREIGN KEY (from_branch_id) REFERENCES branches (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_transfers_to_branch
    FOREIGN KEY (to_branch_id) REFERENCES branches (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_transfers_requested_by
    FOREIGN KEY (requested_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_transfers_dispatched_by
    FOREIGN KEY (dispatched_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_transfers_received_by
    FOREIGN KEY (received_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Notification Templates (Handlebars / Mustache placeholders)
CREATE TABLE IF NOT EXISTS notification_templates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(60) NOT NULL,
  name VARCHAR(120) NOT NULL,
  channel ENUM('IN_APP','EMAIL') NOT NULL DEFAULT 'IN_APP',
  subject_tpl VARCHAR(255) NOT NULL,
  body_tpl TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_templates_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Per-User Notification Preferences
CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id INT NOT NULL,
  email_enabled TINYINT(1) NOT NULL DEFAULT 1,
  in_app_enabled TINYINT(1) NOT NULL DEFAULT 1,
  due_reminders TINYINT(1) NOT NULL DEFAULT 1,
  overdue_alerts TINYINT(1) NOT NULL DEFAULT 1,
  hold_alerts TINYINT(1) NOT NULL DEFAULT 1,
  quiet_hours_start CHAR(5) NULL,
  quiet_hours_end CHAR(5) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_notif_prefs_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Scheduled Automation & Queue Execution Log
CREATE TABLE IF NOT EXISTS scheduled_jobs_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  job_name VARCHAR(80) NOT NULL,
  queue_mode ENUM('BULLMQ_REDIS','IN_PROCESS') NOT NULL DEFAULT 'IN_PROCESS',
  status ENUM('STARTED','SUCCEEDED','FAILED') NOT NULL DEFAULT 'STARTED',
  processed_count INT UNSIGNED NOT NULL DEFAULT 0,
  details_json JSON NULL,
  error_message VARCHAR(500) NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_jobs_log_name_started (job_name, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
