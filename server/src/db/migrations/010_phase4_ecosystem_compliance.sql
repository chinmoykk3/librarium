-- Librarium Phase 4: Ecosystem Integration, MFA, SSO, Webhooks, Compliance & AI Search Telemetry (MySQL 8+ InnoDB)

-- 1. Per-User TOTP MFA Secrets & Backup Codes
CREATE TABLE IF NOT EXISTS user_mfa_secrets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  secret_base32 VARCHAR(128) NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  backup_codes_json JSON NULL,
  verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_mfa_user (user_id),
  CONSTRAINT fk_user_mfa_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Institutional OIDC / SSO Identity Providers
CREATE TABLE IF NOT EXISTS sso_providers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(60) NOT NULL,
  name VARCHAR(150) NOT NULL,
  issuer_url VARCHAR(500) NOT NULL,
  client_id VARCHAR(255) NOT NULL,
  authorization_endpoint VARCHAR(500) NOT NULL,
  token_endpoint VARCHAR(500) NOT NULL,
  jwks_uri VARCHAR(500) NULL,
  auto_provision_role VARCHAR(40) NOT NULL DEFAULT 'Student',
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sso_providers_code (code),
  KEY idx_sso_providers_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Outbound Signed Event Webhooks
CREATE TABLE IF NOT EXISTS outbound_webhooks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  target_url VARCHAR(500) NOT NULL,
  secret_key VARCHAR(255) NOT NULL,
  events_json JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by_user_id INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_outbound_webhooks_active (is_active),
  CONSTRAINT fk_outbound_webhooks_user
    FOREIGN KEY (created_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Outbound Webhook Delivery Attempts Log
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  webhook_id BIGINT UNSIGNED NOT NULL,
  event_name VARCHAR(80) NOT NULL,
  payload_json JSON NOT NULL,
  status ENUM('PENDING','DELIVERED','FAILED') NOT NULL DEFAULT 'PENDING',
  http_status SMALLINT UNSIGNED NULL,
  response_body TEXT NULL,
  attempt_count SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  delivered_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_webhook_deliveries_wh (webhook_id, created_at),
  KEY idx_webhook_deliveries_status (status, created_at),
  CONSTRAINT fk_webhook_deliveries_webhook
    FOREIGN KEY (webhook_id) REFERENCES outbound_webhooks (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. DPDP / GDPR Member Compliance Requests (Export & Anonymize)
CREATE TABLE IF NOT EXISTS compliance_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id INT NOT NULL,
  request_type ENUM('EXPORT','ANONYMIZE') NOT NULL,
  status ENUM('COMPLETED','REJECTED') NOT NULL DEFAULT 'COMPLETED',
  requested_by_user_id INT NULL,
  notes VARCHAR(500) NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_compliance_member (member_id, created_at),
  KEY idx_compliance_type_status (request_type, status),
  CONSTRAINT fk_compliance_member
    FOREIGN KEY (member_id) REFERENCES members (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_compliance_requested_by
    FOREIGN KEY (requested_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Smart / AI Search Telemetry Logs
CREATE TABLE IF NOT EXISTS ai_search_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  query_text VARCHAR(255) NOT NULL,
  mode VARCHAR(40) NOT NULL DEFAULT 'SMART',
  result_count INT UNSIGNED NOT NULL DEFAULT 0,
  latency_ms INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_search_logs_created (created_at),
  KEY idx_ai_search_logs_mode (mode, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
