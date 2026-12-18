-- Librarium Phase 1 Reference & RBAC Seeds (Idempotent)

-- 1. Default Branch
INSERT INTO branches (
  id,
  code,
  name,
  email,
  phone,
  address,
  timezone,
  is_active
) VALUES (
  1,
  'MAIN',
  'Main Campus Library',
  'library@librarium.local',
  '+91 00000 00000',
  'Main Campus Library',
  'Asia/Kolkata',
  1
)
ON DUPLICATE KEY UPDATE code = code;

-- 2. Membership Tiers
INSERT INTO membership_tiers (
  code,
  name,
  max_active_loans,
  max_reservations,
  loan_days,
  max_renewals,
  grace_days,
  fine_per_day_paise,
  max_fine_cap_paise,
  annual_fee_paise,
  is_active
) VALUES
  ('STUDENT',  'Student',       3,  3, 14, 2, 1, 500,  50000,  0,      1),
  ('FACULTY',  'Faculty',       10, 5, 30, 3, 2, 500,  100000, 0,      1),
  ('ALUMNI',   'Alumni',        2,  2, 14, 1, 0, 1000, 50000,  50000,  1),
  ('PUBLIC',   'Public Patron', 2,  1, 7,  1, 0, 1000, 50000,  100000, 1),
  ('STANDARD', 'Standard',      3,  3, 14, 2, 0, 500,  50000,  0,      1)
ON DUPLICATE KEY UPDATE code = code;

-- 3. Roles
INSERT INTO roles (code, name, description) VALUES
  ('SUPER_ADMIN', 'Super Administrator', 'Full institutional access across all modules and settings'),
  ('LIBRARIAN',   'Librarian',           'Full catalog, circulation, fines, members, and reporting operations'),
  ('ASSISTANT',   'Library Assistant',   'Circulation desk, copy intake, and fine collection'),
  ('FACULTY',     'Faculty Member',      'Extended borrowing, holds, and self-service renewals'),
  ('STUDENT',     'Student Patron',      'Catalog discovery, holds, and self-service renewals'),
  ('PUBLIC',      'Public Visitor',      'Read-only public OPAC discovery')
ON DUPLICATE KEY UPDATE code = code;

-- 4. Granular Permissions
INSERT INTO permissions (code, name, description) VALUES
  ('catalog:read',        'Read Catalog',         'View bibliographic works and OPAC records'),
  ('catalog:create',      'Create Catalog',       'Add new bibliographic titles'),
  ('catalog:update',      'Update Catalog',       'Edit bibliographic metadata'),
  ('catalog:delete',      'Delete Catalog',       'Soft-delete or archive bibliographic records'),
  ('catalog:import',      'Import Catalog',       'Bulk import bibliographic works'),
  ('inventory:read',      'Read Inventory',       'View physical book copies and barcodes'),
  ('inventory:create',    'Create Inventory',     'Accession new physical copies'),
  ('inventory:update',    'Update Inventory',     'Update shelf location, condition, and copy status'),
  ('inventory:audit',     'Audit Inventory',      'Conduct shelf stocktake audits'),
  ('members:read',        'Read Members',         'View patron profiles and tiers'),
  ('members:create',      'Create Members',       'Register new library patrons'),
  ('members:update',      'Update Members',       'Edit patron details and tiers'),
  ('members:delete',      'Delete Members',       'Remove eligible patron records'),
  ('members:import',      'Import Members',       'Bulk import patron cohorts'),
  ('members:block',       'Block Members',        'Suspend or reinstate patron borrowing privileges'),
  ('members:clearance',   'Issue Clearance',      'Generate No-Dues clearance certificates'),
  ('circulation:read',    'Read Circulation',     'View borrowings and scanner lookups'),
  ('circulation:issue',   'Issue Books',          'Check out copies to patrons'),
  ('circulation:return',  'Return Books',         'Check in returned copies and grade condition'),
  ('circulation:renew',   'Renew Books',          'Extend active loan due dates'),
  ('circulation:manage',  'Manage Circulation',   'Mark lost items and resolve circulation exceptions'),
  ('reservations:read',   'Read Reservations',    'View waitlist holds'),
  ('reservations:create', 'Create Reservations',  'Place waitlist holds'),
  ('reservations:cancel', 'Cancel Reservations',  'Cancel queued or ready holds'),
  ('fines:read',          'Read Fines',           'View fine ledger and receipts'),
  ('fines:collect',       'Collect Fines',        'Record fine payments and issue receipts'),
  ('fines:waive',         'Waive Fines',          'Waive fines with documented reason'),
  ('reports:read',        'Read Reports',         'View analytics and operational reports'),
  ('reports:export',      'Export Reports',       'Generate server-side Excel and PDF exports'),
  ('settings:read',       'Read Settings',        'View institutional policy, branches, and holidays'),
  ('settings:write',      'Write Settings',       'Modify institutional policy, branches, tiers, and holidays'),
  ('audit:read',          'Read Audit Logs',      'Inspect immutable system audit trail')
ON DUPLICATE KEY UPDATE code = code;

-- 5. Role -> Permission Mappings
-- SUPER_ADMIN: all permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'SUPER_ADMIN';

-- LIBRARIAN: all operational + read settings/audit
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'catalog:read', 'catalog:create', 'catalog:update', 'catalog:delete', 'catalog:import',
  'inventory:read', 'inventory:create', 'inventory:update', 'inventory:audit',
  'members:read', 'members:create', 'members:update', 'members:delete', 'members:import', 'members:block', 'members:clearance',
  'circulation:read', 'circulation:issue', 'circulation:return', 'circulation:renew', 'circulation:manage',
  'reservations:read', 'reservations:create', 'reservations:cancel',
  'fines:read', 'fines:collect', 'fines:waive',
  'reports:read', 'reports:export',
  'settings:read', 'audit:read'
)
WHERE r.code = 'LIBRARIAN';

-- ASSISTANT: desk circulation, copy intake, member registration, fine collection
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'catalog:read', 'catalog:create', 'catalog:update',
  'inventory:read', 'inventory:create', 'inventory:update', 'inventory:audit',
  'members:read', 'members:create',
  'circulation:read', 'circulation:issue', 'circulation:return', 'circulation:renew',
  'reservations:read',
  'fines:read', 'fines:collect',
  'reports:read',
  'settings:read'
)
WHERE r.code = 'ASSISTANT';

-- FACULTY: self-service discovery, holds, renewals, own fines/reports
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'catalog:read',
  'circulation:read', 'circulation:renew',
  'reservations:read', 'reservations:create', 'reservations:cancel',
  'fines:read',
  'reports:read'
)
WHERE r.code = 'FACULTY';

-- STUDENT: self-service discovery, holds, renewals, own fines/reports
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'catalog:read',
  'members:read',
  'circulation:read', 'circulation:renew',
  'reservations:read', 'reservations:create', 'reservations:cancel',
  'fines:read',
  'reports:read'
)
WHERE r.code = 'STUDENT';

-- PUBLIC: read-only catalog
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'catalog:read'
WHERE r.code = 'PUBLIC';

-- 6. Map Existing Users into user_roles
INSERT IGNORE INTO user_roles (user_id, role_id)
SELECT
  u.id,
  r.id
FROM users u
JOIN roles r
  ON r.code = CASE LOWER(TRIM(COALESCE(u.role, '')))
    WHEN 'admin' THEN 'SUPER_ADMIN'
    WHEN 'super_admin' THEN 'SUPER_ADMIN'
    WHEN 'librarian' THEN 'LIBRARIAN'
    WHEN 'assistant' THEN 'ASSISTANT'
    WHEN 'faculty' THEN 'FACULTY'
    WHEN 'public' THEN 'PUBLIC'
    ELSE 'STUDENT'
  END;
