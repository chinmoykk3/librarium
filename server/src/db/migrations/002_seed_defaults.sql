-- Librarium Default Settings Seed (Idempotent)

INSERT INTO settings (
  id,
  library_name,
  library_email,
  library_phone,
  library_address,
  borrow_days,
  fine_per_day,
  max_books
) VALUES (
  1,
  'Librarium Institutional Library',
  'library@librarium.local',
  '+91 00000 00000',
  'Main Campus Library',
  7,
  5.00,
  3
)
ON DUPLICATE KEY UPDATE id = id;
