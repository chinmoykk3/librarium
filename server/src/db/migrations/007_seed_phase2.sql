-- Librarium Phase 2 Seed Data: Notification Templates & Default Secondary Branch

INSERT INTO branches (code, name, email, phone, address, timezone, is_active)
VALUES
  ('ANNEX', 'Science & Engineering Annex', 'annex@librarium.edu', '+91 00000 00002', 'Academic Block B, Ground Floor', 'Asia/Kolkata', 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

INSERT INTO notification_templates (code, name, channel, subject_tpl, body_tpl, is_active)
VALUES
  (
    'DUE_SOON_T3',
    'Due Date Reminder (T-3 Days)',
    'IN_APP',
    'Upcoming Due Date: "{{book_title}}"',
    'Reminder for {{member_name}}: "{{book_title}}" ({{copy_barcode}}) is due on {{due_date}} ({{days_remaining}} day(s) remaining).',
    1
  ),
  (
    'DUE_SOON_T1',
    'Due Date Reminder (T-1 / Today)',
    'IN_APP',
    'Due Tomorrow / Today: "{{book_title}}"',
    'Action required for {{member_name}}: "{{book_title}}" ({{copy_barcode}}) is scheduled for return on {{due_date}}.',
    1
  ),
  (
    'OVERDUE_NOTICE',
    'Overdue Escalation Notice',
    'IN_APP',
    'Overdue Notice ({{overdue_days}}d): "{{book_title}}"',
    '"{{book_title}}" borrowed by {{member_name}} was due on {{due_date}} ({{overdue_days}} day(s) overdue). Estimated fine: Rs. {{estimated_fine_rupees}}.',
    1
  ),
  (
    'HOLD_READY',
    'Reservation Ready for Pickup',
    'IN_APP',
    'Hold Ready: "{{book_title}}"',
    'Good news {{member_name}}: your reserved copy ({{copy_barcode}}) of "{{book_title}}" is ready at {{branch_name}} until {{expires_at}}.',
    1
  ),
  (
    'HOLD_EXPIRING',
    'Hold Pickup Expiring Soon',
    'IN_APP',
    'Hold Expiring: "{{book_title}}"',
    'Your pickup window for "{{book_title}}" expires on {{expires_at}}. Please collect before expiry or the hold will pass to the next patron.',
    1
  ),
  (
    'PAYMENT_RECEIPT',
    'Online Fine Payment Receipt',
    'IN_APP',
    'Payment Confirmed: {{receipt_no}}',
    'Received Rs. {{amount_rupees}} via {{method}} ({{provider}}) for {{member_name}}. Official receipt {{receipt_no}} is available.',
    1
  ),
  (
    'TRANSFER_RECEIVED',
    'Inter-Branch Transfer Received',
    'IN_APP',
    'Transfer Received: {{transfer_code}}',
    'Copy {{copy_barcode}} ("{{book_title}}") has arrived at {{to_branch_name}} and is processed for branch circulation.',
    1
  )
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  subject_tpl = VALUES(subject_tpl),
  body_tpl = VALUES(body_tpl);
