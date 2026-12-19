-- Librarium Identity Card Issuance & Barcode Tracking (MySQL 8+ InnoDB)

CREATE TABLE IF NOT EXISTS member_cards (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id INT NOT NULL,
  card_number VARCHAR(40) NOT NULL,
  barcode_value VARCHAR(64) NOT NULL,
  status ENUM('ACTIVE','LOST','DAMAGED','REVOKED','EXPIRED') NOT NULL DEFAULT 'ACTIVE',
  issue_reason ENUM('NEW_ENROLLMENT','RENEWAL','LOST_REPLACEMENT','DAMAGED_REPLACEMENT','NAME_UPDATE','REISSUE') NOT NULL DEFAULT 'NEW_ENROLLMENT',
  reissue_number SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATE NULL,
  issued_by_user_id INT NULL,
  revoked_at DATETIME NULL,
  revoke_reason VARCHAR(255) NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_member_cards_number (card_number),
  UNIQUE KEY uq_member_cards_barcode (barcode_value),
  KEY idx_member_cards_member_status (member_id, status),
  CONSTRAINT fk_member_cards_member
    FOREIGN KEY (member_id) REFERENCES members (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_member_cards_issued_by
    FOREIGN KEY (issued_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
