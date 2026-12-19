const crypto = require("crypto");
const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");
const { recordAudit } = require("../../services/auditService");

function normStr(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed === "" ? null : trimmed;
}

// ==========================================
// Vendors & Budgets
// ==========================================

async function listVendors() {
  const [rows] = await db.query("SELECT * FROM vendors ORDER BY id DESC");
  return rows;
}

async function createVendor(payload = {}, actor = {}) {
  const code = normStr(payload.code)?.toUpperCase();
  const name = normStr(payload.name);
  if (!code || !name) {
    throw new AppError("Vendor code and name are required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const discountPct = Number(payload.discount_pct || 0);
  const leadTimeDays = Math.max(1, Number.parseInt(payload.lead_time_days, 10) || 14);

  const [res] = await db.query(
    `
    INSERT INTO vendors (code, name, contact_person, email, phone, discount_pct, lead_time_days, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `,
    [
      code,
      name,
      normStr(payload.contact_person),
      normStr(payload.email),
      normStr(payload.phone),
      Number.isFinite(discountPct) ? discountPct : 0,
      leadTimeDays,
    ]
  );

  const [[created]] = await db.query("SELECT * FROM vendors WHERE id = ?", [res.insertId]);
  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "VENDOR_CREATED",
    entityType: "vendors",
    entityId: String(created.id),
    after: created,
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });
  return created;
}

async function listBudgets() {
  const [rows] = await db.query("SELECT * FROM budgets ORDER BY fiscal_year DESC, id DESC");
  return rows;
}

async function createBudget(payload = {}, actor = {}) {
  const fiscalYear = normStr(payload.fiscal_year);
  const department = normStr(payload.department);
  const fundCode = normStr(payload.fund_code)?.toUpperCase();
  const allocatedPaise = Number(payload.allocated_paise);

  if (!fiscalYear || !department || !fundCode || !Number.isInteger(allocatedPaise) || allocatedPaise < 0) {
    throw new AppError("fiscal_year, department, fund_code, and non-negative allocated_paise are required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const [res] = await db.query(
    `
    INSERT INTO budgets (fiscal_year, department, fund_code, allocated_paise, encumbered_paise, spent_paise)
    VALUES (?, ?, ?, ?, 0, 0)
    `,
    [fiscalYear, department, fundCode, allocatedPaise]
  );

  const [[created]] = await db.query("SELECT * FROM budgets WHERE id = ?", [res.insertId]);
  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "BUDGET_CREATED",
    entityType: "budgets",
    entityId: String(created.id),
    after: created,
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });
  return created;
}

// ==========================================
// Purchase Orders & GRNs (Auto-Generate Copies)
// ==========================================

async function listPurchaseOrders() {
  const [orders] = await db.query(
    `
    SELECT
      po.*,
      v.name AS vendor_name,
      v.code AS vendor_code,
      b.fund_code,
      b.department AS budget_department,
      br.name AS branch_name
    FROM purchase_orders po
    JOIN vendors v ON v.id = po.vendor_id
    LEFT JOIN budgets b ON b.id = po.budget_id
    LEFT JOIN branches br ON br.id = po.branch_id
    ORDER BY po.id DESC
    `
  );

  if (orders.length === 0) return [];
  const poIds = orders.map((o) => o.id);
  const [items] = await db.query(
    `
    SELECT
      poi.*,
      bk.title AS book_title,
      bk.isbn AS book_isbn
    FROM purchase_order_items poi
    JOIN books bk ON bk.id = poi.book_id
    WHERE poi.po_id IN (${poIds.map(() => "?").join(", ")})
    ORDER BY poi.id ASC
    `,
    poIds
  );

  const byPo = new Map();
  for (const item of items) {
    if (!byPo.has(item.po_id)) byPo.set(item.po_id, []);
    byPo.get(item.po_id).push(item);
  }

  return orders.map((o) => ({
    ...o,
    items: byPo.get(o.id) || [],
  }));
}

async function createPurchaseOrder(payload = {}, actor = {}) {
  const vendorId = Number(payload.vendor_id);
  const budgetId = payload.budget_id ? Number(payload.budget_id) : null;
  const branchId = payload.branch_id ? Number(payload.branch_id) : 1;
  const rawItems = Array.isArray(payload.items) ? payload.items : [];

  if (!Number.isInteger(vendorId) || vendorId <= 0 || rawItems.length === 0) {
    throw new AppError("vendor_id and at least one item are required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const parsedItems = rawItems.map((item) => {
    const bookId = Number(item.book_id);
    const qty = Number(item.quantity_ordered);
    const unitCost = Number(item.unit_cost_paise || 0);
    if (!Number.isInteger(bookId) || bookId <= 0 || !Number.isInteger(qty) || qty <= 0) {
      throw new AppError("Each PO item requires positive integer book_id and quantity_ordered", 400, {
        code: "VALIDATION_ERROR",
      });
    }
    if (!Number.isInteger(unitCost) || unitCost < 0) {
      throw new AppError("unit_cost_paise must be an integer >= 0", 400, {
        code: "VALIDATION_ERROR",
      });
    }
    return {
      book_id: bookId,
      acquisition_request_id: item.acquisition_request_id ? Number(item.acquisition_request_id) : null,
      quantity_ordered: qty,
      unit_cost_paise: unitCost,
    };
  });

  const totalPaise = parsedItems.reduce(
    (sum, item) => sum + item.quantity_ordered * item.unit_cost_paise,
    0
  );

  return db.withTransaction(async (conn) => {
    const [[vendor]] = await conn.query("SELECT id FROM vendors WHERE id = ?", [vendorId]);
    if (!vendor) {
      throw new AppError("Vendor not found", 404, { code: "VENDOR_NOT_FOUND" });
    }

    if (budgetId) {
      const [[budget]] = await conn.query(
        "SELECT * FROM budgets WHERE id = ? FOR UPDATE",
        [budgetId]
      );
      if (!budget) {
        throw new AppError("Budget not found", 404, { code: "BUDGET_NOT_FOUND" });
      }
      const available =
        Number(budget.allocated_paise) -
        Number(budget.encumbered_paise) -
        Number(budget.spent_paise);
      if (totalPaise > available) {
        throw new AppError("Insufficient remaining budget allocation for this PO", 409, {
          code: "BUDGET_EXCEEDED",
        });
      }
      await conn.query(
        "UPDATE budgets SET encumbered_paise = encumbered_paise + ? WHERE id = ?",
        [totalPaise, budgetId]
      );
    }

    const poNumber = `PO-${new Date().getUTCFullYear()}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    const [poRes] = await conn.query(
      `
      INSERT INTO purchase_orders (
        po_number, vendor_id, budget_id, branch_id, status, total_paise, ordered_by_user_id, notes
      ) VALUES (?, ?, ?, ?, 'DRAFT', ?, ?, ?)
      `,
      [poNumber, vendorId, budgetId, branchId, totalPaise, actor.userId ?? null, normStr(payload.notes)]
    );

    const poId = poRes.insertId;
    for (const item of parsedItems) {
      await conn.query(
        `
        INSERT INTO purchase_order_items (
          po_id, book_id, acquisition_request_id, quantity_ordered, quantity_received, unit_cost_paise
        ) VALUES (?, ?, ?, ?, 0, ?)
        `,
        [poId, item.book_id, item.acquisition_request_id, item.quantity_ordered, item.unit_cost_paise]
      );
    }

    const [[created]] = await conn.query("SELECT * FROM purchase_orders WHERE id = ?", [poId]);
    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "PO_CREATED",
        entityType: "purchase_orders",
        entityId: String(poId),
        after: { ...created, items: parsedItems },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );
    return { ...created, items: parsedItems };
  });
}

async function updatePurchaseOrderStatus(poId, payload = {}, actor = {}) {
  const numericId = Number(poId);
  const nextStatus = String(payload.status || "").trim().toUpperCase();
  if (!["APPROVED", "SENT", "CLOSED", "CANCELLED"].includes(nextStatus)) {
    throw new AppError("Allowed PO statuses: APPROVED, SENT, CLOSED, CANCELLED", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  return db.withTransaction(async (conn) => {
    const [[po]] = await conn.query(
      "SELECT * FROM purchase_orders WHERE id = ? FOR UPDATE",
      [numericId]
    );
    if (!po) {
      throw new AppError("Purchase order not found", 404, { code: "PO_NOT_FOUND" });
    }

    if (nextStatus === "CANCELLED" && po.budget_id && ["DRAFT", "APPROVED", "SENT"].includes(po.status)) {
      await conn.query(
        "UPDATE budgets SET encumbered_paise = GREATEST(encumbered_paise - ?, 0) WHERE id = ?",
        [po.total_paise, po.budget_id]
      );
    }

    await conn.query(
      `
      UPDATE purchase_orders
      SET
        status = ?,
        approved_by_user_id = CASE WHEN ? = 'APPROVED' THEN ? ELSE approved_by_user_id END,
        ordered_at = CASE WHEN ? = 'SENT' THEN COALESCE(ordered_at, NOW()) ELSE ordered_at END
      WHERE id = ?
      `,
      [nextStatus, nextStatus, actor.userId ?? null, nextStatus, numericId]
    );

    const [[updated]] = await conn.query("SELECT * FROM purchase_orders WHERE id = ?", [numericId]);
    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "PO_STATUS_UPDATED",
        entityType: "purchase_orders",
        entityId: String(numericId),
        before: { status: po.status },
        after: { status: nextStatus },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );
    return updated;
  });
}

/**
 * Goods Receipt Note (GRN): receives ordered PO items, auto-generates barcoded book_copies,
 * increments books.quantity & available, and updates budget encumbered -> spent.
 */
async function receivePurchaseOrder(poId, payload = {}, actor = {}) {
  const numericId = Number(poId);

  return db.withTransaction(async (conn) => {
    const [[po]] = await conn.query(
      "SELECT * FROM purchase_orders WHERE id = ? FOR UPDATE",
      [numericId]
    );
    if (!po) {
      throw new AppError("Purchase order not found", 404, { code: "PO_NOT_FOUND" });
    }
    if (["RECEIVED", "CLOSED", "CANCELLED"].includes(po.status)) {
      throw new AppError(`Cannot receive PO in status ${po.status}`, 409, {
        code: "INVALID_PO_STATUS",
      });
    }

    const [poItems] = await conn.query(
      "SELECT * FROM purchase_order_items WHERE po_id = ? FOR UPDATE",
      [numericId]
    );

    const requestedMap = new Map();
    if (Array.isArray(payload.items) && payload.items.length > 0) {
      for (const reqItem of payload.items) {
        requestedMap.set(Number(reqItem.item_id), Number(reqItem.quantity));
      }
    }

    const generatedBarcodes = [];
    let receivedPaise = 0;

    for (const item of poItems) {
      const remaining = Number(item.quantity_ordered) - Number(item.quantity_received);
      if (remaining <= 0) continue;

      const receiveQty =
        requestedMap.size > 0
          ? Math.min(remaining, Math.max(0, requestedMap.get(item.id) || 0))
          : remaining;
      if (receiveQty <= 0) continue;

      await conn.query(
        "UPDATE purchase_order_items SET quantity_received = quantity_received + ? WHERE id = ?",
        [receiveQty, item.id]
      );

      const [[seqRow]] = await conn.query(
        "SELECT COUNT(*) AS cnt FROM book_copies WHERE book_id = ?",
        [item.book_id]
      );
      let seq = Number(seqRow?.cnt || 0) + 1;

      for (let i = 0; i < receiveQty; i += 1) {
        let barcode = `ACC-${item.book_id}-${seq}`;
        const [dup] = await conn.query("SELECT id FROM book_copies WHERE barcode = ?", [barcode]);
        if (dup.length > 0) {
          barcode = `ACC-${item.book_id}-${seq}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        }
        seq += 1;

        await conn.query(
          `
          INSERT INTO book_copies (book_id, branch_id, barcode, condition_grade, status)
          VALUES (?, ?, ?, 'NEW', 'AVAILABLE')
          `,
          [item.book_id, po.branch_id || 1, barcode]
        );
        generatedBarcodes.push({ book_id: item.book_id, barcode });
      }

      await conn.query(
        `
        UPDATE books
        SET
          quantity = quantity + ?,
          available = (SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'AVAILABLE')
        WHERE id = ?
        `,
        [receiveQty, item.book_id, item.book_id]
      );

      if (item.acquisition_request_id) {
        await conn.query(
          "UPDATE acquisition_requests SET status = 'RECEIVED' WHERE id = ?",
          [item.acquisition_request_id]
        );
      }

      receivedPaise += receiveQty * Number(item.unit_cost_paise || 0);
    }

    if (generatedBarcodes.length === 0) {
      throw new AppError("No remaining item quantities to receive on this PO", 400, {
        code: "NOTHING_TO_RECEIVE",
      });
    }

    if (po.budget_id && receivedPaise > 0) {
      await conn.query(
        `
        UPDATE budgets
        SET
          encumbered_paise = GREATEST(encumbered_paise - ?, 0),
          spent_paise = spent_paise + ?
        WHERE id = ?
        `,
        [receivedPaise, receivedPaise, po.budget_id]
      );
    }

    const [reloadedItems] = await conn.query(
      "SELECT quantity_ordered, quantity_received FROM purchase_order_items WHERE po_id = ?",
      [numericId]
    );
    const allReceived = reloadedItems.every(
      (i) => Number(i.quantity_received) >= Number(i.quantity_ordered)
    );
    const nextPoStatus = allReceived ? "RECEIVED" : "PARTIALLY_RECEIVED";

    await conn.query("UPDATE purchase_orders SET status = ? WHERE id = ?", [
      nextPoStatus,
      numericId,
    ]);

    const [[updatedPo]] = await conn.query("SELECT * FROM purchase_orders WHERE id = ?", [numericId]);

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "GRN_RECEIVED",
        entityType: "purchase_orders",
        entityId: String(numericId),
        after: {
          po_number: po.po_number,
          status: nextPoStatus,
          copies_created: generatedBarcodes.length,
          received_paise: receivedPaise,
          barcodes: generatedBarcodes,
        },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      purchase_order: updatedPo,
      copies_created: generatedBarcodes,
      received_paise: receivedPaise,
    };
  });
}

// ==========================================
// Serials / Periodicals
// ==========================================

async function listSerials() {
  const [subs] = await db.query(
    `
    SELECT
      ss.*,
      v.name AS vendor_name,
      br.name AS branch_name,
      (SELECT COUNT(*) FROM serial_issues si WHERE si.subscription_id = ss.id) AS total_issues,
      (SELECT COUNT(*) FROM serial_issues si WHERE si.subscription_id = ss.id AND si.status = 'RECEIVED') AS received_issues
    FROM serial_subscriptions ss
    LEFT JOIN vendors v ON v.id = ss.vendor_id
    LEFT JOIN branches br ON br.id = ss.branch_id
    ORDER BY ss.id DESC
    `
  );
  return subs;
}

async function createSerial(payload = {}) {
  const title = normStr(payload.title);
  if (!title) {
    throw new AppError("Serial title is required", 400, { code: "VALIDATION_ERROR" });
  }
  const freq = String(payload.frequency || "MONTHLY").trim().toUpperCase();
  const [res] = await db.query(
    `
    INSERT INTO serial_subscriptions (issn, title, publisher, vendor_id, branch_id, frequency, status, renewal_date)
    VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
    `,
    [
      normStr(payload.issn),
      title,
      normStr(payload.publisher),
      payload.vendor_id ? Number(payload.vendor_id) : null,
      payload.branch_id ? Number(payload.branch_id) : 1,
      ["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL"].includes(freq) ? freq : "MONTHLY",
      normStr(payload.renewal_date),
    ]
  );
  const [[created]] = await db.query("SELECT * FROM serial_subscriptions WHERE id = ?", [res.insertId]);
  return created;
}

async function listSerialIssues(subscriptionId) {
  const [rows] = await db.query(
    "SELECT * FROM serial_issues WHERE subscription_id = ? ORDER BY id DESC",
    [Number(subscriptionId)]
  );
  return rows;
}

async function addSerialIssue(subscriptionId, payload = {}) {
  const issueNo = normStr(payload.issue_no);
  if (!issueNo) {
    throw new AppError("issue_no is required", 400, { code: "VALIDATION_ERROR" });
  }
  const status = String(payload.status || "EXPECTED").trim().toUpperCase();
  const [res] = await db.query(
    `
    INSERT INTO serial_issues (subscription_id, volume_no, issue_no, expected_date, received_date, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [
      Number(subscriptionId),
      normStr(payload.volume_no),
      issueNo,
      normStr(payload.expected_date),
      status === "RECEIVED" ? new Date().toISOString().slice(0, 10) : normStr(payload.received_date),
      ["EXPECTED", "RECEIVED", "MISSING", "CLAIMED"].includes(status) ? status : "EXPECTED",
      normStr(payload.notes),
    ]
  );
  const [[created]] = await db.query("SELECT * FROM serial_issues WHERE id = ?", [res.insertId]);
  return created;
}

async function updateSerialIssue(issueId, payload = {}) {
  const status = String(payload.status || "RECEIVED").trim().toUpperCase();
  if (!["EXPECTED", "RECEIVED", "MISSING", "CLAIMED"].includes(status)) {
    throw new AppError("Invalid serial issue status", 400, { code: "VALIDATION_ERROR" });
  }
  await db.query(
    `
    UPDATE serial_issues
    SET
      status = ?,
      received_date = CASE WHEN ? = 'RECEIVED' THEN COALESCE(received_date, CURDATE()) ELSE received_date END,
      notes = COALESCE(?, notes)
    WHERE id = ?
    `,
    [status, status, normStr(payload.notes), Number(issueId)]
  );
  const [[updated]] = await db.query("SELECT * FROM serial_issues WHERE id = ?", [Number(issueId)]);
  if (!updated) throw new AppError("Serial issue not found", 404, { code: "NOT_FOUND" });
  return updated;
}

module.exports = {
  listVendors,
  createVendor,
  listBudgets,
  createBudget,
  listPurchaseOrders,
  createPurchaseOrder,
  updatePurchaseOrderStatus,
  receivePurchaseOrder,
  listSerials,
  createSerial,
  listSerialIssues,
  addSerialIssue,
  updateSerialIssue,
};
