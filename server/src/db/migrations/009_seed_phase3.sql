-- Librarium Phase 3 Seed Data: Sample Vendors, Budgets, Study Spaces & Equipment

INSERT INTO vendors (code, name, contact_person, email, phone, discount_pct, lead_time_days, is_active)
VALUES
  ('VND-OREILLY', 'O''Reilly & Technical Press Distributors', 'R. Narayanan', 'orders@techpress.example', '+91 98100 11223', 15.00, 10, 1),
  ('VND-ACADEMIC', 'National Academic Book House', 'S. Kulkarni', 'supply@academicbooks.example', '+91 98100 44556', 20.00, 14, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

INSERT INTO budgets (fiscal_year, department, fund_code, allocated_paise, encumbered_paise, spent_paise)
VALUES
  ('2026-27', 'Computer Science', 'FUND-CS-2026', 25000000, 0, 0),
  ('2026-27', 'General Reference', 'FUND-GEN-2026', 15000000, 0, 0)
ON DUPLICATE KEY UPDATE
  allocated_paise = VALUES(allocated_paise);

INSERT INTO study_spaces (branch_id, code, name, space_type, capacity, floor_location, is_active)
VALUES
  (1, 'RM-201', 'Quiet Research Room 201', 'STUDY_ROOM', 6, 'Level 2, North Wing', 1),
  (1, 'POD-A1', 'Audio/Media Study Pod A1', 'MEDIA_POD', 2, 'Level 1, Digital Bay', 1),
  (1, 'DSK-104', 'Carrel Reading Desk 104', 'READING_DESK', 1, 'Ground Floor Reading Hall', 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

INSERT INTO equipment_items (branch_id, asset_tag, name, category, condition_grade, status)
VALUES
  (1, 'EQ-LAP-001', 'ThinkPad Circulation Loaner #1', 'Laptop', 'GOOD', 'AVAILABLE'),
  (1, 'EQ-CAL-012', 'Scientific Graphing Calculator TI-84', 'Calculator', 'GOOD', 'AVAILABLE'),
  (1, 'EQ-USB-004', 'USB-C 65W Charger Kit', 'Accessory', 'NEW', 'AVAILABLE')
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

INSERT INTO serial_subscriptions (issn, title, publisher, vendor_id, branch_id, frequency, status, renewal_date)
SELECT '0001-0782', 'Communications of the ACM', 'ACM Press', v.id, 1, 'MONTHLY', 'ACTIVE', '2027-03-31'
FROM vendors v
WHERE v.code = 'VND-ACADEMIC'
  AND NOT EXISTS (SELECT 1 FROM serial_subscriptions WHERE issn = '0001-0782');
