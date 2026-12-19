const db = require("../../config/db");
const logger = require("../../config/logger");
const { AppError } = require("../../middleware/errorHandler");
const { recordAudit } = require("../../services/auditService");

const SUPPORTED_JOBS = new Set([
  "due-reminders",
  "overdue-escalations",
  "hold-expiry-sweep",
]);

function getQueueStatus() {
  const redisConfigured = Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim());
  let bullmqAvailable = false;
  if (redisConfigured) {
    try {
      require.resolve("bullmq");
      bullmqAvailable = true;
    } catch {
      bullmqAvailable = false;
    }
  }
  return {
    queue_mode: redisConfigured && bullmqAvailable ? "BULLMQ_REDIS" : "IN_PROCESS",
    redis_configured: redisConfigured,
    bullmq_available: bullmqAvailable,
  };
}

/**
 * Simple Mustache-style {{variable}} template interpolation.
 */
function renderTemplate(templateStr, vars = {}) {
  return String(templateStr || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
    const val = vars[key];
    return val === undefined || val === null ? "" : String(val);
  });
}

async function getTemplateByCode(code) {
  try {
    const [rows] = await db.query(
      "SELECT * FROM notification_templates WHERE code = ? AND is_active = 1 LIMIT 1",
      [code]
    );
    return rows[0] || null;
  } catch (err) {
    if (err && err.code === "ER_NO_SUCH_TABLE") return null;
    throw err;
  }
}

async function insertJobLogStart(jobName, queueMode) {
  try {
    const [res] = await db.query(
      `
      INSERT INTO scheduled_jobs_log (job_name, queue_mode, status, processed_count, started_at)
      VALUES (?, ?, 'STARTED', 0, NOW())
      `,
      [jobName, queueMode]
    );
    return res.insertId;
  } catch {
    return null;
  }
}

async function finishJobLog(logId, { status, processedCount = 0, details = null, errorMessage = null }) {
  if (!logId) return;
  try {
    await db.query(
      `
      UPDATE scheduled_jobs_log
      SET
        status = ?,
        processed_count = ?,
        details_json = ?,
        error_message = ?,
        finished_at = NOW()
      WHERE id = ?
      `,
      [
        status,
        processedCount,
        details ? JSON.stringify(details) : null,
        errorMessage ? String(errorMessage).slice(0, 500) : null,
        logId,
      ]
    );
  } catch {
    // Do not throw from job log updater
  }
}

/**
 * Job 1: Due-Date Reminders (T-3, T-1, T+0) using notification_templates & preferences.
 */
async function runDueRemindersJob() {
  const [rows] = await db.query(
    `
    SELECT
      b.id AS borrowing_id,
      DATE_FORMAT(b.due_date, '%Y-%m-%d') AS due_date,
      DATEDIFF(b.due_date, CURDATE()) AS days_remaining,
      bk.title AS book_title,
      bc.barcode AS copy_barcode,
      m.full_name AS member_name,
      m.user_id,
      COALESCE(np.in_app_enabled, 1) AS in_app_enabled,
      COALESCE(np.due_reminders, 1) AS due_reminders
    FROM borrowings b
    JOIN books bk ON bk.id = b.book_id
    JOIN members m ON m.id = b.member_id
    LEFT JOIN book_copies bc ON bc.id = b.copy_id
    LEFT JOIN notification_preferences np ON np.user_id = m.user_id
    WHERE b.status IN ('Issued', 'ISSUED')
      AND DATEDIFF(b.due_date, CURDATE()) IN (0, 1, 3)
    `
  );

  const tplT3 = await getTemplateByCode("DUE_SOON_T3");
  const tplT1 = await getTemplateByCode("DUE_SOON_T1");

  let dispatched = 0;
  let skippedDuplicates = 0;
  let skippedOptOut = 0;

  for (const row of rows) {
    if (!Number(row.in_app_enabled) || !Number(row.due_reminders)) {
      skippedOptOut += 1;
      continue;
    }

    const daysRem = Number(row.days_remaining);
    const tpl = daysRem >= 3 ? tplT3 : tplT1;
    const vars = {
      member_name: row.member_name,
      book_title: row.book_title,
      copy_barcode: row.copy_barcode || `LOAN-${row.borrowing_id}`,
      due_date: row.due_date,
      days_remaining: daysRem,
    };

    const title = tpl
      ? renderTemplate(tpl.subject_tpl, vars)
      : `Due Date Reminder: "${row.book_title}"`;
    const message = tpl
      ? renderTemplate(tpl.body_tpl, vars)
      : `Reminder for ${row.member_name}: "${row.book_title}" is due on ${row.due_date}.`;

    const [dup] = await db.query(
      `
      SELECT id FROM notifications
      WHERE title = ? AND DATE(created_at) = CURDATE()
        AND ((? IS NULL AND user_id IS NULL) OR user_id = ?)
      LIMIT 1
      `,
      [title, row.user_id ?? null, row.user_id ?? null]
    );

    if (dup.length > 0) {
      skippedDuplicates += 1;
      continue;
    }

    await db.query(
      `
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (?, ?, ?, 'due_reminder')
      `,
      [row.user_id ?? null, title, message]
    );
    dispatched += 1;
  }

  return {
    candidates: rows.length,
    dispatched,
    skipped_duplicates: skippedDuplicates,
    skipped_opt_out: skippedOptOut,
  };
}

/**
 * Job 2: Escalating Overdue Notices (T+1, T+7, T+14+).
 */
async function runOverdueEscalationsJob() {
  const [rows] = await db.query(
    `
    SELECT
      b.id AS borrowing_id,
      DATE_FORMAT(b.due_date, '%Y-%m-%d') AS due_date,
      DATEDIFF(CURDATE(), b.due_date) AS overdue_days,
      COALESCE(b.fine_rate_snapshot_paise, mt.fine_per_day_paise, 500) AS rate_paise,
      bk.title AS book_title,
      m.full_name AS member_name,
      m.user_id,
      COALESCE(np.in_app_enabled, 1) AS in_app_enabled,
      COALESCE(np.overdue_alerts, 1) AS overdue_alerts
    FROM borrowings b
    JOIN books bk ON bk.id = b.book_id
    JOIN members m ON m.id = b.member_id
    LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
    LEFT JOIN notification_preferences np ON np.user_id = m.user_id
    WHERE b.status IN ('Issued', 'ISSUED', 'OVERDUE')
      AND b.due_date < CURDATE()
    `
  );

  const tpl = await getTemplateByCode("OVERDUE_NOTICE");
  let dispatched = 0;
  let skippedDuplicates = 0;
  let skippedOptOut = 0;

  for (const row of rows) {
    if (!Number(row.in_app_enabled) || !Number(row.overdue_alerts)) {
      skippedOptOut += 1;
      continue;
    }

    const overdueDays = Number(row.overdue_days || 0);
    const estFineRupees = ((overdueDays * Number(row.rate_paise || 500)) / 100).toFixed(2);
    const vars = {
      member_name: row.member_name,
      book_title: row.book_title,
      due_date: row.due_date,
      overdue_days: overdueDays,
      estimated_fine_rupees: estFineRupees,
    };

    const title = tpl
      ? renderTemplate(tpl.subject_tpl, vars)
      : `Overdue Notice (${overdueDays}d): "${row.book_title}"`;
    const message = tpl
      ? renderTemplate(tpl.body_tpl, vars)
      : `"${row.book_title}" borrowed by ${row.member_name} is ${overdueDays} day(s) overdue (Est. Rs. ${estFineRupees}).`;

    const [dup] = await db.query(
      `
      SELECT id FROM notifications
      WHERE title = ? AND DATE(created_at) = CURDATE()
        AND ((? IS NULL AND user_id IS NULL) OR user_id = ?)
      LIMIT 1
      `,
      [title, row.user_id ?? null, row.user_id ?? null]
    );

    if (dup.length > 0) {
      skippedDuplicates += 1;
      continue;
    }

    await db.query(
      `
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (?, ?, ?, 'overdue')
      `,
      [row.user_id ?? null, title, message]
    );
    dispatched += 1;
  }

  return {
    candidates: rows.length,
    dispatched,
    skipped_duplicates: skippedDuplicates,
    skipped_opt_out: skippedOptOut,
  };
}

/**
 * Job 3: Hold Expiry Sweep — expires READY reservations past deadline and promotes next QUEUED patron.
 */
async function runHoldExpirySweepJob() {
  return db.withTransaction(async (conn) => {
    const [expiredHolds] = await conn.query(
      `
      SELECT
        r.id,
        r.book_id,
        r.pickup_branch_id,
        r.assigned_copy_id,
        bk.title AS book_title
      FROM reservations r
      JOIN books bk ON bk.id = r.book_id
      WHERE r.status = 'READY'
        AND r.expires_at IS NOT NULL
        AND r.expires_at < NOW()
      FOR UPDATE
      `
    );

    let expiredCount = 0;
    let promotedCount = 0;
    let releasedCopies = 0;

    for (const hold of expiredHolds) {
      await conn.query(
        "UPDATE reservations SET status = 'EXPIRED' WHERE id = ?",
        [hold.id]
      );
      expiredCount += 1;

      if (!hold.assigned_copy_id) continue;

      const [nextQueued] = await conn.query(
        `
        SELECT r.id, r.member_id, m.user_id, m.full_name, br.name AS branch_name
        FROM reservations r
        JOIN members m ON m.id = r.member_id
        LEFT JOIN branches br ON br.id = r.pickup_branch_id
        WHERE r.book_id = ? AND r.status = 'QUEUED'
        ORDER BY r.queue_position ASC, r.id ASC
        LIMIT 1
        FOR UPDATE
        `,
        [hold.book_id]
      );

      if (nextQueued.length > 0) {
        const next = nextQueued[0];
        await conn.query(
          `
          UPDATE reservations
          SET
            status = 'READY',
            assigned_copy_id = ?,
            ready_at = NOW(),
            expires_at = DATE_ADD(NOW(), INTERVAL 48 HOUR)
          WHERE id = ?
          `,
          [hold.assigned_copy_id, next.id]
        );
        promotedCount += 1;

        try {
          await conn.query(
            `
            INSERT INTO notifications (user_id, title, message, type)
            VALUES (?, ?, ?, 'hold')
            `,
            [
              next.user_id ?? null,
              `Hold Ready: "${hold.book_title}"`,
              `Your reserved copy of "${hold.book_title}" is ready for pickup at ${next.branch_name || "Main Library"} for 48 hours.`,
            ]
          );
        } catch {
          // Non-blocking notification
        }
      } else {
        await conn.query(
          "UPDATE book_copies SET status = 'AVAILABLE' WHERE id = ? AND status = 'RESERVED'",
          [hold.assigned_copy_id]
        );
        await conn.query(
          `
          UPDATE books
          SET available = (
            SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'AVAILABLE'
          )
          WHERE id = ?
          `,
          [hold.book_id, hold.book_id]
        );
        releasedCopies += 1;
      }
    }

    return {
      expired_holds: expiredCount,
      promoted_holds: promotedCount,
      released_copies: releasedCopies,
    };
  });
}

async function runJob(jobName, actor = {}) {
  if (!SUPPORTED_JOBS.has(jobName)) {
    throw new AppError(`Unknown automation job "${jobName}"`, 400, {
      code: "UNKNOWN_JOB",
    });
  }

  const queueStatus = getQueueStatus();
  const logId = await insertJobLogStart(jobName, queueStatus.queue_mode);

  try {
    let result;
    if (jobName === "due-reminders") {
      result = await runDueRemindersJob();
    } else if (jobName === "overdue-escalations") {
      result = await runOverdueEscalationsJob();
    } else {
      result = await runHoldExpirySweepJob();
    }

    const processedCount = Number(
      result.dispatched ?? result.expired_holds ?? 0
    );

    await finishJobLog(logId, {
      status: "SUCCEEDED",
      processedCount,
      details: result,
    });

    try {
      await recordAudit({
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? "SYSTEM",
        action: "AUTOMATION_JOB_EXECUTED",
        entityType: "scheduled_jobs_log",
        entityId: String(logId || jobName),
        after: { jobName, queue_mode: queueStatus.queue_mode, ...result },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      });
    } catch {
      // Non-blocking audit
    }

    return {
      job_name: jobName,
      queue_mode: queueStatus.queue_mode,
      log_id: logId,
      ...result,
    };
  } catch (err) {
    await finishJobLog(logId, {
      status: "FAILED",
      processedCount: 0,
      errorMessage: err.message,
    });
    throw err;
  }
}

async function getAutomationStatus() {
  const queueStatus = getQueueStatus();

  const [logs] = await db.query(
    `
    SELECT *
    FROM scheduled_jobs_log
    ORDER BY id DESC
    LIMIT 25
    `
  );

  const [[dueUpcoming]] = await db.query(
    `
    SELECT COUNT(*) AS count
    FROM borrowings
    WHERE status IN ('Issued', 'ISSUED')
      AND DATEDIFF(due_date, CURDATE()) IN (0, 1, 3)
    `
  );

  const [[overdueCount]] = await db.query(
    `
    SELECT COUNT(*) AS count
    FROM borrowings
    WHERE status IN ('Issued', 'ISSUED', 'OVERDUE')
      AND due_date < CURDATE()
    `
  );

  const [[expiringHolds]] = await db.query(
    `
    SELECT COUNT(*) AS count
    FROM reservations
    WHERE status = 'READY'
      AND expires_at IS NOT NULL
      AND expires_at < NOW()
    `
  );

  return {
    ...queueStatus,
    pending_counts: {
      due_reminders: Number(dueUpcoming?.count || 0),
      overdue_escalations: Number(overdueCount?.count || 0),
      expired_holds: Number(expiringHolds?.count || 0),
    },
    recent_runs: logs,
  };
}

async function listTemplates() {
  const [rows] = await db.query(
    "SELECT * FROM notification_templates ORDER BY id ASC"
  );
  return rows;
}

async function updateTemplate(id, payload = {}, actor = {}) {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError("Invalid template id", 400, { code: "VALIDATION_ERROR" });
  }

  const [[existing]] = await db.query(
    "SELECT * FROM notification_templates WHERE id = ?",
    [numericId]
  );
  if (!existing) {
    throw new AppError("Notification template not found", 404, {
      code: "TEMPLATE_NOT_FOUND",
    });
  }

  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : existing.name;
  const subjectTpl =
    typeof payload.subject_tpl === "string" && payload.subject_tpl.trim()
      ? payload.subject_tpl.trim()
      : existing.subject_tpl;
  const bodyTpl =
    typeof payload.body_tpl === "string" && payload.body_tpl.trim()
      ? payload.body_tpl.trim()
      : existing.body_tpl;
  const isActive =
    payload.is_active !== undefined ? (payload.is_active ? 1 : 0) : existing.is_active;

  await db.query(
    `
    UPDATE notification_templates
    SET name = ?, subject_tpl = ?, body_tpl = ?, is_active = ?
    WHERE id = ?
    `,
    [name, subjectTpl, bodyTpl, isActive, numericId]
  );

  const [[updated]] = await db.query(
    "SELECT * FROM notification_templates WHERE id = ?",
    [numericId]
  );

  try {
    await recordAudit({
      actorUserId: actor.userId ?? null,
      actorRole: actor.role ?? null,
      action: "NOTIFICATION_TEMPLATE_UPDATED",
      entityType: "notification_templates",
      entityId: String(numericId),
      before: existing,
      after: updated,
      ipAddress: actor.ipAddress ?? null,
      requestId: actor.requestId ?? null,
    });
  } catch {
    // Non-blocking audit
  }

  return updated;
}

async function getUserNotificationPreferences(userId) {
  const [rows] = await db.query(
    "SELECT * FROM notification_preferences WHERE user_id = ? LIMIT 1",
    [userId]
  );
  if (rows.length > 0) return rows[0];
  return {
    user_id: userId,
    email_enabled: 1,
    in_app_enabled: 1,
    due_reminders: 1,
    overdue_alerts: 1,
    hold_alerts: 1,
    quiet_hours_start: null,
    quiet_hours_end: null,
  };
}

async function updateUserNotificationPreferences(userId, payload = {}) {
  const emailEnabled = payload.email_enabled === undefined ? 1 : payload.email_enabled ? 1 : 0;
  const inAppEnabled = payload.in_app_enabled === undefined ? 1 : payload.in_app_enabled ? 1 : 0;
  const dueReminders = payload.due_reminders === undefined ? 1 : payload.due_reminders ? 1 : 0;
  const overdueAlerts = payload.overdue_alerts === undefined ? 1 : payload.overdue_alerts ? 1 : 0;
  const holdAlerts = payload.hold_alerts === undefined ? 1 : payload.hold_alerts ? 1 : 0;
  const quietStart =
    typeof payload.quiet_hours_start === "string" && payload.quiet_hours_start.trim()
      ? payload.quiet_hours_start.trim().slice(0, 5)
      : null;
  const quietEnd =
    typeof payload.quiet_hours_end === "string" && payload.quiet_hours_end.trim()
      ? payload.quiet_hours_end.trim().slice(0, 5)
      : null;

  await db.query(
    `
    INSERT INTO notification_preferences (
      user_id, email_enabled, in_app_enabled, due_reminders, overdue_alerts, hold_alerts, quiet_hours_start, quiet_hours_end
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      email_enabled = VALUES(email_enabled),
      in_app_enabled = VALUES(in_app_enabled),
      due_reminders = VALUES(due_reminders),
      overdue_alerts = VALUES(overdue_alerts),
      hold_alerts = VALUES(hold_alerts),
      quiet_hours_start = VALUES(quiet_hours_start),
      quiet_hours_end = VALUES(quiet_hours_end)
    `,
    [
      userId,
      emailEnabled,
      inAppEnabled,
      dueReminders,
      overdueAlerts,
      holdAlerts,
      quietStart,
      quietEnd,
    ]
  );

  return getUserNotificationPreferences(userId);
}

let schedulerTimer = null;

function startInProcessScheduler(intervalMs = 15 * 60 * 1000) {
  if (process.env.NODE_ENV === "test" || schedulerTimer) {
    return null;
  }
  schedulerTimer = setInterval(async () => {
    try {
      await runJob("hold-expiry-sweep", { role: "SYSTEM" });
    } catch (err) {
      logger.warn({ err: err.message }, "Scheduled hold-expiry-sweep failed");
    }
  }, intervalMs);
  if (typeof schedulerTimer.unref === "function") {
    schedulerTimer.unref();
  }
  return schedulerTimer;
}

function stopInProcessScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

module.exports = {
  SUPPORTED_JOBS,
  getQueueStatus,
  renderTemplate,
  runDueRemindersJob,
  runOverdueEscalationsJob,
  runHoldExpirySweepJob,
  runJob,
  getAutomationStatus,
  listTemplates,
  updateTemplate,
  getUserNotificationPreferences,
  updateUserNotificationPreferences,
  startInProcessScheduler,
  stopInProcessScheduler,
};
