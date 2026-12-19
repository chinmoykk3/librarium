import { v1Api, unwrapData } from "../api/axios";

// Vendors, Budgets, Purchase Orders & Serials
export const getVendors = async () => unwrapData(await v1Api.get("/vendors"));
export const createVendor = async (data) => unwrapData(await v1Api.post("/vendors", data));

export const getBudgets = async () => unwrapData(await v1Api.get("/budgets"));
export const createBudget = async (data) => unwrapData(await v1Api.post("/budgets", data));

export const getPurchaseOrders = async () => unwrapData(await v1Api.get("/purchase-orders"));
export const createPurchaseOrder = async (data) => unwrapData(await v1Api.post("/purchase-orders", data));
export const updatePurchaseOrderStatus = async (id, status) =>
  unwrapData(await v1Api.patch(`/purchase-orders/${id}/status`, { status }));
export const receivePurchaseOrder = async (id, data = {}) =>
  unwrapData(await v1Api.post(`/purchase-orders/${id}/receive`, data));

export const getSerials = async () => unwrapData(await v1Api.get("/serials"));
export const createSerial = async (data) => unwrapData(await v1Api.post("/serials", data));
export const getSerialIssues = async (id) => unwrapData(await v1Api.get(`/serials/${id}/issues`));
export const addSerialIssue = async (id, data) => unwrapData(await v1Api.post(`/serials/${id}/issues`, data));
export const updateSerialIssue = async (issueId, status) =>
  unwrapData(await v1Api.patch(`/serials/issues/${issueId}`, { status }));

// Study Spaces & Equipment Loans
export const getSpaces = async () => unwrapData(await v1Api.get("/spaces"));
export const createSpace = async (data) => unwrapData(await v1Api.post("/spaces", data));
export const getSpaceBookings = async (params = {}) =>
  unwrapData(await v1Api.get("/space-bookings", { params }));
export const createSpaceBooking = async (data) =>
  unwrapData(await v1Api.post("/space-bookings", data));
export const updateSpaceBookingStatus = async (id, status) =>
  unwrapData(await v1Api.patch(`/space-bookings/${id}`, { status }));

export const getEquipment = async () => unwrapData(await v1Api.get("/equipment"));
export const createEquipment = async (data) => unwrapData(await v1Api.post("/equipment", data));
export const getEquipmentLoans = async () => unwrapData(await v1Api.get("/equipment/loans"));
export const issueEquipment = async (id, data) =>
  unwrapData(await v1Api.post(`/equipment/${id}/issue`, data));
export const returnEquipment = async (loanId) =>
  unwrapData(await v1Api.post(`/equipment/loans/${loanId}/return`));

// Digital Assets, Reading Lists & Library Events
export const getBookAssets = async (bookId) => unwrapData(await v1Api.get(`/books/${bookId}/assets`));
export const createBookAsset = async (bookId, data) =>
  unwrapData(await v1Api.post(`/books/${bookId}/assets`, data));
export const getSignedAssetUrl = async (assetId) =>
  unwrapData(await v1Api.get(`/assets/${assetId}/signed-url`));

export const getReadingLists = async () => unwrapData(await v1Api.get("/reading-lists"));
export const createReadingList = async (data) => unwrapData(await v1Api.post("/reading-lists", data));
export const addReadingListItem = async (listId, data) =>
  unwrapData(await v1Api.post(`/reading-lists/${listId}/items`, data));

export const getEvents = async () => unwrapData(await v1Api.get("/events"));
export const createEvent = async (data) => unwrapData(await v1Api.post("/events", data));
export const rsvpEvent = async (eventId, memberId) =>
  unwrapData(await v1Api.post(`/events/${eventId}/rsvp`, { member_id: memberId }));
export const getEventRegistrations = async (eventId) =>
  unwrapData(await v1Api.get(`/events/${eventId}/registrations`));
export const markEventAttended = async (regId) =>
  unwrapData(await v1Api.patch(`/events/registrations/${regId}/attend`));
