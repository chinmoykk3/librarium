const express = require("express");
const { z } = require("zod");
const { validate } = require("../../middleware/validate");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const controller = require("./system.controller");

const router = express.Router();

const idParamsSchema = z.object({
  id: z.coerce.number().int().positive("Valid numeric id is required"),
});

const createBranchSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Branch code must be at least 2 characters")
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, "Branch code must be alphanumeric"),
  name: z.string().trim().min(2, "Branch name is required").max(150),
  email: z.string().trim().email().max(190).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  timezone: z.string().trim().min(1).max(64).optional(),
  is_active: z.boolean().optional(),
});

const updateBranchSchema = createBranchSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided for update",
  });

const listHolidaysQuerySchema = z.object({
  branch_id: z.coerce.number().int().positive().optional(),
  year: z.coerce.number().int().min(1970).max(2100).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const createHolidaySchema = z.object({
  branch_id: z.coerce.number().int().positive().nullable().optional(),
  holiday_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "holiday_date must be YYYY-MM-DD"),
  name: z.string().trim().min(2, "Holiday name is required").max(120),
});

const listAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  entity_type: z.string().trim().min(1).max(50).optional(),
  action: z.string().trim().min(1).max(80).optional(),
  actor_user_id: z.coerce.number().int().positive().optional(),
  entity_id: z.string().trim().min(1).max(64).optional(),
});

const createNotificationSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  message: z.string().trim().min(1, "Message is required").max(2000),
  type: z.string().trim().max(50).optional().default("info"),
  user_id: z.coerce.number().int().positive().nullable().optional(),
});

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(180),
  message: z.string().trim().min(2, "Message is required").max(2000),
  severity: z.enum(["INFO", "WARNING", "CRITICAL"]).optional().default("INFO"),
  is_active: z.boolean().optional().default(true),
  starts_at: z.string().trim().min(1).nullable().optional(),
  ends_at: z.string().trim().min(1).nullable().optional(),
});

const updateAnnouncementSchema = createAnnouncementSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided for update",
  });

// Branches
router.get(
  "/branches",
  authenticate,
  authorize("settings:read"),
  controller.listBranches
);
router.post(
  "/branches",
  authenticate,
  authorize("settings:write"),
  validate({ body: createBranchSchema }),
  controller.createBranch
);
router.patch(
  "/branches/:id",
  authenticate,
  authorize("settings:write"),
  validate({ params: idParamsSchema, body: updateBranchSchema }),
  controller.updateBranch
);

// Holidays
router.get(
  "/holidays",
  authenticate,
  authorize("settings:read"),
  validate({ query: listHolidaysQuerySchema }),
  controller.listHolidays
);
router.post(
  "/holidays",
  authenticate,
  authorize("settings:write"),
  validate({ body: createHolidaySchema }),
  controller.createHoliday
);
router.delete(
  "/holidays/:id",
  authenticate,
  authorize("settings:write"),
  validate({ params: idParamsSchema }),
  controller.deleteHoliday
);

// Audit Logs
router.get(
  "/audit-logs",
  authenticate,
  authorize("audit:read"),
  validate({ query: listAuditLogsQuerySchema }),
  controller.listAuditLogs
);

// Health Probes
router.get("/health/live", controller.healthLive);
router.get("/health/ready", controller.healthReady);

// Scoped Notifications (v1)
router.get("/notifications", authenticate, controller.listNotifications);
router.post(
  "/notifications",
  authenticate,
  authorize("notifications:write", "Admin"),
  validate({ body: createNotificationSchema }),
  controller.createNotification
);
router.patch(
  "/notifications/read-all",
  authenticate,
  controller.markAllNotificationsRead
);
router.patch(
  "/notifications/read/all",
  authenticate,
  controller.markAllNotificationsRead
);
router.put(
  "/notifications/read/all",
  authenticate,
  controller.markAllNotificationsRead
);
router.patch(
  "/notifications/:id/read",
  authenticate,
  validate({ params: idParamsSchema }),
  controller.markNotificationRead
);
router.put(
  "/notifications/:id/read",
  authenticate,
  validate({ params: idParamsSchema }),
  controller.markNotificationRead
);
router.delete(
  "/notifications/:id",
  authenticate,
  validate({ params: idParamsSchema }),
  controller.deleteNotification
);
router.delete("/notifications", authenticate, controller.clearNotifications);

// Announcements
router.get("/announcements", controller.listActiveAnnouncements);
router.get(
  "/announcements/all",
  authenticate,
  authorize("Admin", "SUPER_ADMIN", "LIBRARIAN"),
  controller.listAllAnnouncements
);
router.post(
  "/announcements",
  authenticate,
  authorize("Admin", "SUPER_ADMIN", "LIBRARIAN"),
  validate({ body: createAnnouncementSchema }),
  controller.createAnnouncement
);
router.patch(
  "/announcements/:id",
  authenticate,
  authorize("Admin", "SUPER_ADMIN", "LIBRARIAN"),
  validate({ params: idParamsSchema, body: updateAnnouncementSchema }),
  controller.updateAnnouncement
);
router.delete(
  "/announcements/:id",
  authenticate,
  authorize("Admin", "SUPER_ADMIN", "LIBRARIAN"),
  validate({ params: idParamsSchema }),
  controller.deleteAnnouncement
);

module.exports = router;
