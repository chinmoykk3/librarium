const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");
const { recordAudit } = require("../../services/auditService");

function normStr(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed === "" ? null : trimmed;
}

async function listSpaces() {
  const [rows] = await db.query(
    `
    SELECT s.*, br.name AS branch_name, br.code AS branch_code
    FROM study_spaces s
    LEFT JOIN branches br ON br.id = s.branch_id
    ORDER BY s.id ASC
    `
  );
  return rows;
}

async function createSpace(payload = {}) {
  const code = normStr(payload.code)?.toUpperCase();
  const name = normStr(payload.name);
  if (!code || !name) {
    throw new AppError("Space code and name are required", 400, { code: "VALIDATION_ERROR" });
  }
  const spaceType = ["STUDY_ROOM", "READING_DESK", "MEDIA_POD"].includes(
    String(payload.space_type || "").toUpperCase()
  )
    ? String(payload.space_type).toUpperCase()
    : "STUDY_ROOM";

  const [res] = await db.query(
    `
    INSERT INTO study_spaces (branch_id, code, name, space_type, capacity, floor_location, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
    `,
    [
      payload.branch_id ? Number(payload.branch_id) : 1,
      code,
      name,
      spaceType,
      Math.max(1, Number.parseInt(payload.capacity, 10) || 4),
      normStr(payload.floor_location),
    ]
  );
  const [[created]] = await db.query("SELECT * FROM study_spaces WHERE id = ?", [res.insertId]);
  return created;
}

async function listBookings(query = {}) {
  const conditions = [];
  const params = [];
  if (query.booking_date) {
    conditions.push("sb.booking_date = ?");
    params.push(String(query.booking_date).slice(0, 10));
  }
  if (query.space_id) {
    conditions.push("sb.space_id = ?");
    params.push(Number(query.space_id));
  }
  if (query.member_id) {
    conditions.push("sb.member_id = ?");
    params.push(Number(query.member_id));
  }
  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await db.query(
    `
    SELECT
      sb.*,
      s.code AS space_code,
      s.name AS space_name,
      s.space_type,
      m.full_name AS member_name,
      m.member_code
    FROM space_bookings sb
    JOIN study_spaces s ON s.id = sb.space_id
    JOIN members m ON m.id = sb.member_id
    ${whereSql}
    ORDER BY sb.booking_date DESC, sb.start_time ASC, sb.id DESC
    LIMIT 100
    `,
    params
  );
  return rows;
}

async function createBooking(payload = {}, actor = {}) {
  const spaceId = Number(payload.space_id);
  const memberId = Number(payload.member_id);
  const bookingDate = normStr(payload.booking_date)?.slice(0, 10);
  const startTime = normStr(payload.start_time)?.slice(0, 5);
  const endTime = normStr(payload.end_time)?.slice(0, 5);

  if (!spaceId || !memberId || !bookingDate || !startTime || !endTime) {
    throw new AppError("space_id, member_id, booking_date, start_time, and end_time are required", 400, {
      code: "VALIDATION_ERROR",
    });
  }
  if (startTime >= endTime) {
    throw new AppError("end_time must be after start_time", 400, { code: "VALIDATION_ERROR" });
  }

  return db.withTransaction(async (conn) => {
    const [[space]] = await conn.query(
      "SELECT id, is_active FROM study_spaces WHERE id = ? FOR UPDATE",
      [spaceId]
    );
    if (!space || !space.is_active) {
      throw new AppError("Study space not found or inactive", 404, { code: "SPACE_NOT_FOUND" });
    }

    const [conflicts] = await conn.query(
      `
      SELECT id FROM space_bookings
      WHERE space_id = ?
        AND booking_date = ?
        AND status IN ('CONFIRMED', 'CHECKED_IN')
        AND start_time < ?
        AND end_time > ?
      FOR UPDATE
      `,
      [spaceId, bookingDate, endTime, startTime]
    );

    if (conflicts.length > 0) {
      throw new AppError("Selected time slot overlaps an existing reservation", 409, {
        code: "SLOT_CONFLICT",
      });
    }

    const [res] = await conn.query(
      `
      INSERT INTO space_bookings (space_id, member_id, booking_date, start_time, end_time, status, purpose)
      VALUES (?, ?, ?, ?, ?, 'CONFIRMED', ?)
      `,
      [spaceId, memberId, bookingDate, startTime, endTime, normStr(payload.purpose)]
    );

    const [[created]] = await conn.query("SELECT * FROM space_bookings WHERE id = ?", [res.insertId]);
    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "SPACE_BOOKED",
        entityType: "space_bookings",
        entityId: String(created.id),
        after: created,
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );
    return created;
  });
}

async function updateBookingStatus(bookingId, payload = {}) {
  const nextStatus = String(payload.status || "").trim().toUpperCase();
  if (!["CHECKED_IN", "COMPLETED", "CANCELLED", "NO_SHOW"].includes(nextStatus)) {
    throw new AppError("Invalid space booking status", 400, { code: "VALIDATION_ERROR" });
  }
  await db.query(
    `
    UPDATE space_bookings
    SET
      status = ?,
      checked_in_at = CASE WHEN ? = 'CHECKED_IN' THEN COALESCE(checked_in_at, NOW()) ELSE checked_in_at END
    WHERE id = ?
    `,
    [nextStatus, nextStatus, Number(bookingId)]
  );
  const [[updated]] = await db.query("SELECT * FROM space_bookings WHERE id = ?", [Number(bookingId)]);
  if (!updated) throw new AppError("Booking not found", 404, { code: "NOT_FOUND" });
  return updated;
}

// ==========================================
// Equipment / AV Lending
// ==========================================

async function listEquipment() {
  const [rows] = await db.query(
    `
    SELECT e.*, br.name AS branch_name
    FROM equipment_items e
    LEFT JOIN branches br ON br.id = e.branch_id
    ORDER BY e.id DESC
    `
  );
  return rows;
}

async function createEquipment(payload = {}) {
  const assetTag = normStr(payload.asset_tag)?.toUpperCase();
  const name = normStr(payload.name);
  const category = normStr(payload.category) || "General";
  if (!assetTag || !name) {
    throw new AppError("asset_tag and name are required", 400, { code: "VALIDATION_ERROR" });
  }
  const [res] = await db.query(
    `
    INSERT INTO equipment_items (branch_id, asset_tag, name, category, condition_grade, status)
    VALUES (?, ?, ?, ?, 'GOOD', 'AVAILABLE')
    `,
    [payload.branch_id ? Number(payload.branch_id) : 1, assetTag, name, category]
  );
  const [[created]] = await db.query("SELECT * FROM equipment_items WHERE id = ?", [res.insertId]);
  return created;
}

async function listEquipmentLoans() {
  const [rows] = await db.query(
    `
    SELECT
      el.*,
      e.asset_tag,
      e.name AS equipment_name,
      e.category,
      m.full_name AS member_name,
      m.member_code
    FROM equipment_loans el
    JOIN equipment_items e ON e.id = el.equipment_id
    JOIN members m ON m.id = el.member_id
    ORDER BY FIELD(el.status, 'ISSUED', 'RETURNED'), el.id DESC
    LIMIT 100
    `
  );
  return rows;
}

async function issueEquipment(equipmentId, payload = {}, actor = {}) {
  const memberId = Number(payload.member_id);
  const hours = Math.max(1, Number.parseInt(payload.hours, 10) || 24);
  if (!memberId) {
    throw new AppError("member_id is required", 400, { code: "VALIDATION_ERROR" });
  }

  return db.withTransaction(async (conn) => {
    const [[equip]] = await conn.query(
      "SELECT * FROM equipment_items WHERE id = ? FOR UPDATE",
      [Number(equipmentId)]
    );
    if (!equip) {
      throw new AppError("Equipment item not found", 404, { code: "NOT_FOUND" });
    }
    if (equip.status !== "AVAILABLE") {
      throw new AppError(`Equipment ${equip.asset_tag} is ${equip.status}`, 409, {
        code: "EQUIPMENT_UNAVAILABLE",
      });
    }

    const dueAt = new Date(Date.now() + hours * 3600 * 1000);
    const [loanRes] = await conn.query(
      `
      INSERT INTO equipment_loans (equipment_id, member_id, issued_by_user_id, due_at, status, notes)
      VALUES (?, ?, ?, ?, 'ISSUED', ?)
      `,
      [equip.id, memberId, actor.userId ?? null, dueAt, normStr(payload.notes)]
    );
    await conn.query("UPDATE equipment_items SET status = 'ISSUED' WHERE id = ?", [equip.id]);

    const [[created]] = await conn.query("SELECT * FROM equipment_loans WHERE id = ?", [loanRes.insertId]);
    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "EQUIPMENT_ISSUED",
        entityType: "equipment_loans",
        entityId: String(created.id),
        after: created,
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );
    return created;
  });
}

async function returnEquipment(loanId, actor = {}) {
  return db.withTransaction(async (conn) => {
    const [[loan]] = await conn.query(
      "SELECT * FROM equipment_loans WHERE id = ? FOR UPDATE",
      [Number(loanId)]
    );
    if (!loan) {
      throw new AppError("Equipment loan not found", 404, { code: "NOT_FOUND" });
    }
    if (loan.status === "RETURNED") {
      throw new AppError("Equipment already returned", 409, { code: "ALREADY_RETURNED" });
    }

    await conn.query(
      "UPDATE equipment_loans SET status = 'RETURNED', returned_at = NOW() WHERE id = ?",
      [loan.id]
    );
    await conn.query("UPDATE equipment_items SET status = 'AVAILABLE' WHERE id = ?", [
      loan.equipment_id,
    ]);

    const [[updated]] = await conn.query("SELECT * FROM equipment_loans WHERE id = ?", [loan.id]);
    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "EQUIPMENT_RETURNED",
        entityType: "equipment_loans",
        entityId: String(loan.id),
        after: updated,
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );
    return updated;
  });
}

module.exports = {
  listSpaces,
  createSpace,
  listBookings,
  createBooking,
  updateBookingStatus,
  listEquipment,
  createEquipment,
  listEquipmentLoans,
  issueEquipment,
  returnEquipment,
};
