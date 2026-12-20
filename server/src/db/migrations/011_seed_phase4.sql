-- Librarium Phase 4 Seed Data (Idempotent)

-- 1. Inactive sample institutional OIDC SSO provider
INSERT INTO sso_providers (
  code,
  name,
  issuer_url,
  client_id,
  authorization_endpoint,
  token_endpoint,
  jwks_uri,
  auto_provision_role,
  is_active
) VALUES (
  'CAMPUS-OIDC',
  'Campus OIDC SSO',
  'https://sso.campus.edu',
  'librarium-client',
  'https://sso.campus.edu/oauth2/authorize',
  'https://sso.campus.edu/oauth2/token',
  'https://sso.campus.edu/.well-known/jwks.json',
  'Student',
  0
)
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

-- 2. Inactive sample outbound SIEM audit webhook
INSERT INTO outbound_webhooks (
  name,
  target_url,
  secret_key,
  events_json,
  is_active
)
SELECT
  'SIEM Audit Forwarder',
  'https://hooks.campus.edu/librarium',
  'replace_with_webhook_secret',
  '["CIRCULATION_ISSUE","FINE_PAID","MEMBER_ANONYMIZED"]',
  0
WHERE NOT EXISTS (
  SELECT 1 FROM outbound_webhooks WHERE name = 'SIEM Audit Forwarder'
);
