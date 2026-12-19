const express = require("express");
const { authenticate } = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const ctrl = require("./digital.controller");

const router = express.Router();

// Digital Library Assets & Short-Lived Signed URLs
router.get("/books/:id/assets", ctrl.getBookAssets);
router.post("/books/:id/assets", authenticate, authorize("digital:manage", "Admin"), ctrl.createBookAsset);
router.get("/assets/:id/signed-url", authenticate, authorize("digital:read"), ctrl.getSignedUrl);
router.get("/digital/access/:token", ctrl.accessSignedAsset);

// Course Reading Lists
router.get("/reading-lists", ctrl.getReadingLists);
router.post("/reading-lists", authenticate, authorize("catalog:create", "Admin"), ctrl.createReadingList);
router.post("/reading-lists/:id/items", authenticate, authorize("catalog:create", "Admin"), ctrl.addReadingListItem);
router.delete("/reading-lists/:id/items/:itemId", authenticate, authorize("catalog:update", "Admin"), ctrl.removeReadingListItem);

// Library Events & RSVP
router.get("/events", authenticate, authorize("events:read"), ctrl.getEvents);
router.post("/events", authenticate, authorize("events:manage", "Admin"), ctrl.createEvent);
router.post("/events/:id/rsvp", authenticate, authorize("events:rsvp", "events:manage", "Admin"), ctrl.rsvpEvent);
router.get("/events/:id/registrations", authenticate, authorize("events:manage", "Admin"), ctrl.getEventRegistrations);
router.patch("/events/registrations/:regId/attend", authenticate, authorize("events:manage", "Admin"), ctrl.markAttended);

module.exports = router;
