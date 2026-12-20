const crypto = require("crypto");
const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");
const { recordAudit } = require("../../services/auditService");
const { validateIsbn, normalizeIsbn } = require("../../utils/isbn");
const { getMetricsSnapshot } = require("../../middleware/metrics");

const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ALLOWED_SSO_PROVISION_ROLES = new Set([
  "STUDENT",
  "FACULTY",
  "ASSISTANT",
  "LIBRARIAN",
  "PUBLIC",
]);

function normStr(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed === "" ? null : trimmed;
}

function parsePositiveId(val, label = "id") {
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`Valid positive ${label} is required`, 400, {
      code: "VALIDATION_ERROR",
    });
  }
  return num;
}

function validateHttpUrl(rawUrl, fieldName) {
  const str = normStr(rawUrl);
  if (!str) {
    throw new AppError(`${fieldName} is required`, 400, {
      code: "VALIDATION_ERROR",
    });
  }
  let parsed;
  try {
    parsed = new URL(str);
  } catch {
    throw new AppError(`${fieldName} must be a valid URL`, 400, {
      code: "VALIDATION_ERROR",
    });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError(`${fieldName} must use http or https protocol`, 400, {
      code: "VALIDATION_ERROR",
    });
  }
  return parsed.toString();
}

function parseJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function maskSecret(secret) {
  if (!secret) return "****";
  const str = String(secret);
  if (str.length <= 4) return "****";
  return `${"*".repeat(Math.min(12, str.length - 4))}${str.slice(-4)}`;
}

function generateUlid() {
  let time = Date.now();
  let timeChars = "";
  for (let i = 0; i < 10; i += 1) {
    timeChars = CROCKFORD_BASE32[time % 32] + timeChars;
    time = Math.floor(time / 32);
  }
  const randomBytes = crypto.randomBytes(10);
  let randChars = "";
  let buffer = 0;
  let bitsLeft = 0;
  for (const byte of randomBytes) {
    buffer = (buffer << 8) | byte;
    bitsLeft += 8;
    while (bitsLeft >= 5) {
      bitsLeft -= 5;
      randChars += CROCKFORD_BASE32[(buffer >> bitsLeft) & 31];
    }
  }
  return (timeChars + randChars).slice(0, 26);
}

function escapeXml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function unescapeXml(val) {
  return String(val ?? "")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

async function safeCountQuery(sql, params = []) {
  try {
    const [[row]] = await db.query(sql, params);
    return Number(row?.cnt || 0);
  } catch (err) {
    if (err?.code === "ER_NO_SUCH_TABLE" || err?.errno === 1146) {
      return 0;
    }
    throw err;
  }
}

async function safeListQuery(executor, sql, params = []) {
  try {
    const [rows] = await executor.query(sql, params);
    return Array.isArray(rows) ? rows : [];
  } catch (err) {
    if (err?.code === "ER_NO_SUCH_TABLE" || err?.errno === 1146) {
      return [];
    }
    throw err;
  }
}

// ==========================================
// 1. Telemetry & Observability
// ==========================================

async function getTelemetrySnapshot() {
  const [books, members, borrowings, unpaidFines, activeWebhooks] =
    await Promise.all([
      safeCountQuery("SELECT COUNT(*) AS cnt FROM books WHERE deleted_at IS NULL"),
      safeCountQuery("SELECT COUNT(*) AS cnt FROM members WHERE deleted_at IS NULL"),
      safeCountQuery(
        "SELECT COUNT(*) AS cnt FROM borrowings WHERE status IN ('Issued', 'ISSUED', 'OVERDUE')"
      ),
      safeCountQuery(
        "SELECT COUNT(*) AS cnt FROM fines WHERE status IN ('PENDING', 'UNPAID', 'PARTIAL')"
      ),
      safeCountQuery(
        "SELECT COUNT(*) AS cnt FROM outbound_webhooks WHERE is_active = 1"
      ),
    ]);

  return {
    metrics: getMetricsSnapshot(),
    database: {
      books,
      members,
      borrowings,
      unpaid_fines: unpaidFines,
      active_webhooks: activeWebhooks,
    },
  };
}

// ==========================================
// 2. SSO Providers Administration
// ==========================================

async function listSsoProviders() {
  const [rows] = await db.query(
    `
    SELECT
      id, code, name, issuer_url, client_id,
      authorization_endpoint, token_endpoint, jwks_uri,
      auto_provision_role, is_active, created_at
    FROM sso_providers
    ORDER BY id DESC
    `
  );
  return rows;
}

async function createSsoProvider(payload = {}, actor = {}) {
  const code = normStr(payload.code)?.toUpperCase();
  const name = normStr(payload.name);
  const clientId = normStr(payload.client_id);

  if (!code || !/^[A-Z0-9_-]{2,40}$/.test(code)) {
    throw new AppError(
      "SSO provider code must be 2-40 alphanumeric, dash, or underscore characters",
      400,
      { code: "VALIDATION_ERROR" }
    );
  }
  if (!name) {
    throw new AppError("SSO provider name is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }
  if (!clientId) {
    throw new AppError("SSO client_id is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const issuerUrl = validateHttpUrl(payload.issuer_url, "issuer_url");
  const authEndpoint = payload.authorization_endpoint
    ? validateHttpUrl(payload.authorization_endpoint, "authorization_endpoint")
    : null;
  const tokenEndpoint = payload.token_endpoint
    ? validateHttpUrl(payload.token_endpoint, "token_endpoint")
    : null;
  const jwksUri = payload.jwks_uri
    ? validateHttpUrl(payload.jwks_uri, "jwks_uri")
    : null;

  const rawRole = normStr(payload.auto_provision_role) || "Student";
  if (!ALLOWED_SSO_PROVISION_ROLES.has(rawRole.toUpperCase())) {
    throw new AppError(
      "auto_provision_role must be one of Student, Faculty, Assistant, Librarian, or Public",
      400,
      { code: "VALIDATION_ERROR" }
    );
  }

  const isActive =
    payload.is_active === undefined ? 1 : payload.is_active ? 1 : 0;

  const [res] = await db.query(
    `
    INSERT INTO sso_providers (
      code, name, issuer_url, client_id,
      authorization_endpoint, token_endpoint, jwks_uri,
      auto_provision_role, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      code,
      name,
      issuerUrl,
      clientId,
      authEndpoint,
      tokenEndpoint,
      jwksUri,
      rawRole,
      isActive,
    ]
  );

  const [[created]] = await db.query(
    "SELECT * FROM sso_providers WHERE id = ?",
    [res.insertId]
  );

  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "SSO_PROVIDER_CREATED",
    entityType: "sso_providers",
    entityId: String(created.id),
    after: created,
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });

  return created;
}

async function toggleSsoProvider(id, payload = {}, actor = {}) {
  const providerId = parsePositiveId(id, "provider id");
  const [[existing]] = await db.query(
    "SELECT * FROM sso_providers WHERE id = ?",
    [providerId]
  );
  if (!existing) {
    throw new AppError("SSO provider not found", 404, {
      code: "SSO_PROVIDER_NOT_FOUND",
    });
  }

  const nextActive =
    typeof payload?.is_active === "boolean"
      ? payload.is_active
        ? 1
        : 0
      : existing.is_active
        ? 0
        : 1;

  await db.query("UPDATE sso_providers SET is_active = ? WHERE id = ?", [
    nextActive,
    providerId,
  ]);
  const [[updated]] = await db.query(
    "SELECT * FROM sso_providers WHERE id = ?",
    [providerId]
  );

  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "SSO_PROVIDER_TOGGLED",
    entityType: "sso_providers",
    entityId: String(providerId),
    before: { is_active: existing.is_active },
    after: { is_active: updated.is_active },
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });

  return updated;
}

// ==========================================
// 3. Outbound Signed Webhooks
// ==========================================

function formatWebhookRow(row) {
  if (!row) return null;
  const events = parseJsonArray(row.events_json);
  const { secret_key, ...rest } = row;
  return {
    ...rest,
    events,
    secret_key_masked: maskSecret(secret_key),
  };
}

async function listWebhooks() {
  const [hooks] = await db.query(
    `
    SELECT
      w.id, w.name, w.target_url, w.secret_key, w.events_json,
      w.is_active, w.created_by_user_id, w.created_at
    FROM outbound_webhooks w
    ORDER BY w.id DESC
    `
  );

  const deliveries = await safeListQuery(
    db,
    `
    SELECT
      d.id, d.webhook_id, w.name AS webhook_name,
      d.event_name, d.status, d.http_status, d.response_body,
      d.attempt_count, d.delivered_at, d.created_at
    FROM webhook_deliveries d
    LEFT JOIN outbound_webhooks w ON w.id = d.webhook_id
    ORDER BY d.id DESC
    LIMIT 50
    `
  );

  return {
    webhooks: hooks.map(formatWebhookRow),
    deliveries,
  };
}

async function createWebhook(payload = {}, actor = {}) {
  const name = normStr(payload.name);
  if (!name) {
    throw new AppError("Webhook name is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const targetUrl = validateHttpUrl(payload.target_url, "target_url");

  const rawEvents = payload.events ?? payload.events_json;
  const events = parseJsonArray(rawEvents)
    .map((ev) => normStr(ev))
    .filter(Boolean);
  if (events.length === 0) {
    throw new AppError("At least one subscribed event name is required", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const secretKey =
    normStr(payload.secret_key) || crypto.randomBytes(24).toString("hex");
  const isActive =
    payload.is_active === undefined ? 1 : payload.is_active ? 1 : 0;

  const [res] = await db.query(
    `
    INSERT INTO outbound_webhooks (
      name, target_url, secret_key, events_json, is_active, created_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?)
    `,
    [
      name,
      targetUrl,
      secretKey,
      JSON.stringify(events),
      isActive,
      actor.userId ?? null,
    ]
  );

  const [[created]] = await db.query(
    "SELECT * FROM outbound_webhooks WHERE id = ?",
    [res.insertId]
  );

  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "WEBHOOK_CREATED",
    entityType: "outbound_webhooks",
    entityId: String(created.id),
    after: formatWebhookRow(created),
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });

  return formatWebhookRow(created);
}

async function toggleWebhook(id, payload = {}, actor = {}) {
  const webhookId = parsePositiveId(id, "webhook id");
  const [[existing]] = await db.query(
    "SELECT * FROM outbound_webhooks WHERE id = ?",
    [webhookId]
  );
  if (!existing) {
    throw new AppError("Webhook not found", 404, { code: "WEBHOOK_NOT_FOUND" });
  }

  const nextActive =
    typeof payload?.is_active === "boolean"
      ? payload.is_active
        ? 1
        : 0
      : existing.is_active
        ? 0
        : 1;

  await db.query("UPDATE outbound_webhooks SET is_active = ? WHERE id = ?", [
    nextActive,
    webhookId,
  ]);

  const [[updated]] = await db.query(
    "SELECT * FROM outbound_webhooks WHERE id = ?",
    [webhookId]
  );

  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "WEBHOOK_TOGGLED",
    entityType: "outbound_webhooks",
    entityId: String(webhookId),
    before: { is_active: existing.is_active },
    after: { is_active: updated.is_active },
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });

  return formatWebhookRow(updated);
}

async function deleteWebhook(id, actor = {}) {
  const webhookId = parsePositiveId(id, "webhook id");
  const [[existing]] = await db.query(
    "SELECT * FROM outbound_webhooks WHERE id = ?",
    [webhookId]
  );
  if (!existing) {
    throw new AppError("Webhook not found", 404, { code: "WEBHOOK_NOT_FOUND" });
  }

  await db.query("DELETE FROM webhook_deliveries WHERE webhook_id = ?", [
    webhookId,
  ]);
  await db.query("DELETE FROM outbound_webhooks WHERE id = ?", [webhookId]);

  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "WEBHOOK_DELETED",
    entityType: "outbound_webhooks",
    entityId: String(webhookId),
    before: formatWebhookRow(existing),
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });

  return { deleted: true, id: webhookId };
}

function computeWebhookSignature(secretKey, bodyString) {
  return `sha256=${crypto
    .createHmac("sha256", String(secretKey || ""))
    .update(bodyString)
    .digest("hex")}`;
}

async function deliverWebhook(webhook, eventName, payload = {}) {
  const envelope = {
    event: eventName,
    webhook_id: webhook.id,
    timestamp: new Date().toISOString(),
    data: payload,
  };
  const bodyString = JSON.stringify(envelope);
  const signature = computeWebhookSignature(webhook.secret_key, bodyString);

  let status = "FAILED";
  let httpStatus = null;
  let responseBody = null;
  let deliveredAt = null;

  try {
    const res = await fetch(webhook.target_url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Librarium-Event": eventName,
        "X-Librarium-Signature": signature,
      },
      body: bodyString,
      signal: AbortSignal.timeout(3000),
    });

    httpStatus = res.status;
    const rawText = await res.text().catch(() => "");
    responseBody = rawText ? rawText.slice(0, 1000) : null;
    if (res.ok) {
      status = "DELIVERED";
      deliveredAt = new Date();
    }
  } catch (err) {
    status = "FAILED";
    responseBody = String(err?.message || "Webhook delivery failed").slice(
      0,
      1000
    );
  }

  const [insertRes] = await db.query(
    `
    INSERT INTO webhook_deliveries (
      webhook_id, event_name, payload_json, status,
      http_status, response_body, attempt_count, delivered_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `,
    [
      webhook.id,
      eventName,
      bodyString,
      status,
      httpStatus,
      responseBody,
      deliveredAt,
    ]
  );

  const [[deliveryRow]] = await db.query(
    "SELECT * FROM webhook_deliveries WHERE id = ?",
    [insertRes.insertId]
  );

  return (
    deliveryRow || {
      id: insertRes.insertId,
      webhook_id: webhook.id,
      event_name: eventName,
      payload_json: bodyString,
      status,
      http_status: httpStatus,
      response_body: responseBody,
      attempt_count: 1,
      delivered_at: deliveredAt,
    }
  );
}

async function testWebhook(id) {
  const webhookId = parsePositiveId(id, "webhook id");
  const [[webhook]] = await db.query(
    "SELECT * FROM outbound_webhooks WHERE id = ?",
    [webhookId]
  );
  if (!webhook) {
    throw new AppError("Webhook not found", 404, { code: "WEBHOOK_NOT_FOUND" });
  }

  return deliverWebhook(webhook, "webhook.test", {
    message: "Librarium outbound webhook test ping",
    webhook_id: webhook.id,
    webhook_name: webhook.name,
  });
}

function webhookMatchesEvent(events, eventName) {
  if (!Array.isArray(events) || events.length === 0) return false;
  return events.some((pattern) => {
    const p = String(pattern || "").trim();
    if (p === "*" || p === eventName) return true;
    if (p.endsWith(".*")) {
      const prefix = p.slice(0, -1);
      return eventName.startsWith(prefix);
    }
    return false;
  });
}

async function dispatchWebhookEvent(eventName, payload = {}) {
  const hooks = await safeListQuery(
    db,
    "SELECT * FROM outbound_webhooks WHERE is_active = 1"
  );
  const matching = hooks.filter((h) =>
    webhookMatchesEvent(parseJsonArray(h.events_json), eventName)
  );

  if (matching.length === 0) {
    return { event: eventName, dispatched: 0, results: [] };
  }

  const settled = await Promise.allSettled(
    matching.map((hook) => deliverWebhook(hook, eventName, payload))
  );

  const results = settled.map((entry, idx) =>
    entry.status === "fulfilled"
      ? entry.value
      : {
          webhook_id: matching[idx].id,
          event_name: eventName,
          status: "FAILED",
          response_body: String(entry.reason?.message || "Dispatch error"),
        }
  );

  return {
    event: eventName,
    dispatched: matching.length,
    results,
  };
}

// ==========================================
// 4. MARC21 & Dublin Core Catalog Standards
// ==========================================

async function exportDublinCoreXml() {
  const [books] = await db.query(
    `
    SELECT id, title, author, category, isbn, isbn_13, published_year
    FROM books
    WHERE deleted_at IS NULL
    ORDER BY id ASC
    `
  );

  const recordsXml = books
    .map((b) => {
      const identifier = b.isbn_13 || b.isbn || `LIBRARIUM-${b.id}`;
      const lines = [
        "  <oai_dc:dc>",
        `    <dc:title>${escapeXml(b.title)}</dc:title>`,
        `    <dc:creator>${escapeXml(b.author || "Unknown")}</dc:creator>`,
        `    <dc:subject>${escapeXml(b.category || "General")}</dc:subject>`,
        `    <dc:identifier>${escapeXml(identifier)}</dc:identifier>`,
        "    <dc:language>en</dc:language>",
        "    <dc:publisher>Librarium</dc:publisher>",
      ];
      if (b.published_year) {
        lines.push(`    <dc:date>${escapeXml(String(b.published_year))}</dc:date>`);
      }
      lines.push("  </oai_dc:dc>");
      return lines.join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<oai_dc:dcCollection xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    recordsXml,
    "</oai_dc:dcCollection>",
  ]
    .filter(Boolean)
    .join("\n");
}

async function exportMarc21Json() {
  const [books] = await db.query(
    `
    SELECT id, title, author, category, isbn, isbn_13, published_year
    FROM books
    WHERE deleted_at IS NULL
    ORDER BY id ASC
    `
  );

  return books.map((b) => {
    const isbnValue = b.isbn_13 || b.isbn || null;
    const fields = [{ "001": String(b.id) }];

    if (isbnValue) {
      fields.push({
        "020": {
          ind1: " ",
          ind2: " ",
          subfields: [{ a: String(isbnValue) }],
        },
      });
    }

    fields.push({
      100: {
        ind1: "1",
        ind2: " ",
        subfields: [{ a: String(b.author || "Unknown") }],
      },
    });

    fields.push({
      245: {
        ind1: "1",
        ind2: "0",
        subfields: [{ a: String(b.title || "Untitled") }],
      },
    });

    const pubSubfields = [{ b: "Librarium" }];
    if (b.published_year) {
      pubSubfields.push({ c: String(b.published_year) });
    }
    fields.push({
      260: {
        ind1: " ",
        ind2: " ",
        subfields: pubSubfields,
      },
    });

    fields.push({
      650: {
        ind1: " ",
        ind2: "0",
        subfields: [{ a: String(b.category || "General") }],
      },
    });

    return {
      leader: "00000nam a2200000 i 4500",
      fields,
    };
  });
}

function getMarcSubfield(fields, tag, code) {
  if (!Array.isArray(fields)) return null;
  for (const fieldObj of fields) {
    if (!fieldObj || typeof fieldObj !== "object") continue;
    const data = fieldObj[tag];
    if (!data) continue;
    if (typeof data === "string") return normStr(data);
    if (Array.isArray(data.subfields)) {
      for (const sf of data.subfields) {
        if (sf && typeof sf === "object" && sf[code] !== undefined) {
          const val = normStr(sf[code]);
          if (val) return val;
        }
      }
    }
  }
  return null;
}

function parseMarc21Records(payload) {
  let raw = payload;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      throw new AppError("Invalid MARC21 JSON payload", 400, {
        code: "INVALID_STANDARDS_PAYLOAD",
      });
    }
  }

  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.records)
      ? raw.records
      : raw && typeof raw === "object"
        ? [raw]
        : null;

  if (!list) {
    throw new AppError("MARC21_JSON payload must be an array of records", 400, {
      code: "INVALID_STANDARDS_PAYLOAD",
    });
  }

  return list.map((rec) => {
    const fields = Array.isArray(rec?.fields) ? rec.fields : [];
    const title =
      getMarcSubfield(fields, "245", "a") ||
      normStr(rec?.datafield?.["245"]?.a) ||
      normStr(rec?.title);
    const author =
      getMarcSubfield(fields, "100", "a") ||
      getMarcSubfield(fields, "700", "a") ||
      normStr(rec?.datafield?.["100"]?.a) ||
      normStr(rec?.author) ||
      "Unknown";
    const isbn =
      getMarcSubfield(fields, "020", "a") ||
      normStr(rec?.datafield?.["020"]?.a) ||
      normStr(rec?.isbn);
    const category =
      getMarcSubfield(fields, "650", "a") ||
      normStr(rec?.datafield?.["650"]?.a) ||
      normStr(rec?.category) ||
      "General";
    const dateRaw =
      getMarcSubfield(fields, "260", "c") ||
      getMarcSubfield(fields, "264", "c") ||
      normStr(rec?.published_year);
    const yearMatch = dateRaw ? String(dateRaw).match(/\b(1[5-9]\d{2}|20\d{2})\b/) : null;
    const published_year = yearMatch ? Number(yearMatch[1]) : null;

    return { title, author, isbn, category, published_year };
  });
}

function extractXmlTag(block, tagName) {
  const regex = new RegExp(
    `<(?:[a-zA-Z0-9_-]+:)?${tagName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tagName}>`,
    "i"
  );
  const match = block.match(regex);
  return match ? normStr(unescapeXml(match[1])) : null;
}

function extractAllXmlTags(block, tagName) {
  const regex = new RegExp(
    `<(?:[a-zA-Z0-9_-]+:)?${tagName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tagName}>`,
    "gi"
  );
  const results = [];
  let match;
  while ((match = regex.exec(block)) !== null) {
    const val = normStr(unescapeXml(match[1]));
    if (val) results.push(val);
  }
  return results;
}

function parseDublinCoreXmlRecords(payload) {
  if (typeof payload !== "string" || !payload.trim()) {
    throw new AppError("DUBLIN_CORE_XML payload must be a non-empty XML string", 400, {
      code: "INVALID_STANDARDS_PAYLOAD",
    });
  }

  const dcBlocks = [];
  const blockRegex =
    /<(?:oai_dc:)?dc\b[^>]*>([\s\S]*?)<\/(?:oai_dc:)?dc>/gi;
  let match;
  while ((match = blockRegex.exec(payload)) !== null) {
    dcBlocks.push(match[1]);
  }

  if (dcBlocks.length === 0 && /<dc:title\b/i.test(payload)) {
    dcBlocks.push(payload);
  }

  if (dcBlocks.length === 0) {
    throw new AppError("No Dublin Core <oai_dc:dc> records found in XML", 400, {
      code: "INVALID_STANDARDS_PAYLOAD",
    });
  }

  return dcBlocks.map((block) => {
    const title = extractXmlTag(block, "title");
    const author = extractXmlTag(block, "creator") || "Unknown";
    const category = extractXmlTag(block, "subject") || "General";
    const identifiers = extractAllXmlTags(block, "identifier");

    let isbn = null;
    for (const idVal of identifiers) {
      const cleaned = idVal.replace(/^isbn[:\s]*/i, "").trim();
      const check = validateIsbn(cleaned);
      if (check.valid) {
        isbn = check.normalized;
        break;
      }
      if (!isbn && /^[0-9Xx-\s]{10,17}$/.test(cleaned)) {
        isbn = cleaned;
      }
    }

    const dateRaw = extractXmlTag(block, "date");
    const yearMatch = dateRaw ? String(dateRaw).match(/\b(1[5-9]\d{2}|20\d{2})\b/) : null;
    const published_year = yearMatch ? Number(yearMatch[1]) : null;

    return { title, author, isbn, category, published_year };
  });
}

async function importCatalogStandards({ format, payload } = {}, actor = {}) {
  const fmt = normStr(format)?.toUpperCase();
  if (fmt !== "MARC21_JSON" && fmt !== "DUBLIN_CORE_XML") {
    throw new AppError("format must be MARC21_JSON or DUBLIN_CORE_XML", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const parsedRecords =
    fmt === "MARC21_JSON"
      ? parseMarc21Records(payload)
      : parseDublinCoreXmlRecords(payload);

  const [existingRows] = await db.query(
    "SELECT id, title, isbn, isbn_10, isbn_13 FROM books WHERE deleted_at IS NULL"
  );

  const seenIsbns = new Set();
  const seenTitles = new Set();
  for (const row of existingRows) {
    if (row.isbn) seenIsbns.add(normalizeIsbn(row.isbn));
    if (row.isbn_10) seenIsbns.add(normalizeIsbn(row.isbn_10));
    if (row.isbn_13) seenIsbns.add(normalizeIsbn(row.isbn_13));
    if (row.title) seenTitles.add(String(row.title).trim().toLowerCase());
  }

  let imported = 0;
  let skipped = 0;
  const records = [];

  for (const item of parsedRecords) {
    const title = normStr(item.title);
    if (!title) {
      skipped += 1;
      records.push({ status: "SKIPPED", reason: "Missing title" });
      continue;
    }

    const titleKey = title.toLowerCase();
    let isbnNorm = null;
    let isbn10 = null;
    let isbn13 = null;

    if (item.isbn) {
      const check = validateIsbn(item.isbn);
      if (check.valid) {
        isbnNorm = check.normalized;
        isbn10 = check.isbn10;
        isbn13 = check.isbn13;
      } else {
        isbnNorm = normalizeIsbn(item.isbn).slice(0, 32) || null;
      }
    }

    const duplicateIsbn =
      (isbnNorm && seenIsbns.has(isbnNorm)) ||
      (isbn10 && seenIsbns.has(isbn10)) ||
      (isbn13 && seenIsbns.has(isbn13));
    const duplicateTitle = seenTitles.has(titleKey);

    if (duplicateIsbn || duplicateTitle) {
      skipped += 1;
      records.push({
        status: "SKIPPED",
        title,
        isbn: isbn13 || isbnNorm,
        reason: duplicateIsbn ? "Duplicate ISBN" : "Duplicate title",
      });
      continue;
    }

    const [insertRes] = await db.query(
      `
      INSERT INTO books (
        public_id, title, author, category, isbn, isbn_10, isbn_13,
        quantity, available, published_year
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
      `,
      [
        generateUlid(),
        title.slice(0, 255),
        (item.author || "Unknown").slice(0, 255),
        (item.category || "General").slice(0, 120),
        isbnNorm,
        isbn10,
        isbn13,
        item.published_year || null,
      ]
    );

    seenTitles.add(titleKey);
    if (isbnNorm) seenIsbns.add(isbnNorm);
    if (isbn10) seenIsbns.add(isbn10);
    if (isbn13) seenIsbns.add(isbn13);

    imported += 1;
    records.push({
      status: "IMPORTED",
      id: insertRes.insertId,
      title,
      author: item.author || "Unknown",
      isbn: isbn13 || isbnNorm,
    });
  }

  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "CATALOG_STANDARDS_IMPORTED",
    entityType: "books",
    entityId: fmt,
    after: { format: fmt, imported, skipped },
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });

  return { imported, skipped, records };
}

// ==========================================
// 5. SIP2 Self-Check Kiosk Adapter
// ==========================================

function formatSip2Timestamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${yyyy}${mm}${dd}    ${hh}${mi}${ss}`;
}

function computeSip2Checksum(messagePrefix) {
  let sum = 0;
  for (let i = 0; i < messagePrefix.length; i += 1) {
    sum = (sum + messagePrefix.charCodeAt(i)) & 0xffff;
  }
  const checksum = ((~sum + 1) & 0xffff).toString(16).toUpperCase().padStart(4, "0");
  return checksum;
}

/**
 * Formats a 3M SIP2 response with pipe-delimited variable fields, AY sequence, and AZ 4-hex checksum.
 * Supports both:
 * - formatSip2Response(code, fixedAndFieldsStringOrArray, aySeq)
 * - formatSip2Response(code, fieldsArray, aySeq)
 */
function formatSip2Response(code, fieldsOrFixed = [], aySeqOrUndefined = "0", maybeAySeq = null) {
  let fixedHeader = "";
  let fieldEntries = [];
  let aySeq = "0";

  if (Array.isArray(fieldsOrFixed)) {
    fieldEntries = fieldsOrFixed;
    aySeq = String(aySeqOrUndefined ?? "0");
  } else if (typeof fieldsOrFixed === "string") {
    if (Array.isArray(aySeqOrUndefined)) {
      fixedHeader = fieldsOrFixed;
      fieldEntries = aySeqOrUndefined;
      aySeq = String(maybeAySeq ?? "0");
    } else {
      fixedHeader = fieldsOrFixed;
      aySeq = String(aySeqOrUndefined ?? "0");
    }
  }

  const varPart = fieldEntries
    .filter((entry) => entry && entry.value !== undefined && entry.value !== null)
    .map((entry) => `${entry.tag}${String(entry.value).replace(/\|/g, " ")}`)
    .join("|");

  const body = varPart
    ? `${code}${fixedHeader}${varPart}|AY${aySeq}AZ`
    : `${code}${fixedHeader}AY${aySeq}AZ`;

  const checksum = computeSip2Checksum(body);
  return `${body}${checksum}`;
}

function parseSip2Message(rawMessage) {
  const msg = String(rawMessage || "").trim();
  if (msg.length < 2) {
    throw new AppError("SIP2 message is required", 400, {
      code: "INVALID_SIP2_MESSAGE",
    });
  }

  const commandCode = msg.slice(0, 2);
  const rest = msg.slice(2);
  const fields = {};

  // Split by pipe; the first segment contains fixed fields + possibly the first tagged field
  const segments = rest.split("|").filter((s) => s.length > 0);
  const knownTags = new Set([
    "AA", "AB", "AC", "AD", "AE", "AF", "AG", "AH", "AJ", "AO",
    "AP", "AQ", "AY", "AZ", "BH", "BL", "BO", "BP", "BQ", "BV",
    "CN", "CO", "CP", "CQ",
  ]);

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (i === 0) {
      // Find first known 2-letter uppercase tag inside segment 0 if fixed-length header precedes it
      const match = seg.match(
        /(AA|AB|AC|AD|AE|AF|AO|AP|AQ|AY|BH|BL|BO|BV|CN|CO|CP)(.*)$/
      );
      if (match) {
        fields[match[1]] = match[2];
        continue;
      }
    }

    if (seg.startsWith("AY")) {
      const ayMatch = seg.match(/^AY(\d+)AZ([0-9A-Fa-f]{4})?$/);
      if (ayMatch) {
        fields.AY = ayMatch[1];
        if (ayMatch[2]) fields.AZ = ayMatch[2].toUpperCase();
        continue;
      }
    }

    const tag = seg.slice(0, 2);
    if (knownTags.has(tag)) {
      fields[tag] = seg.slice(2);
    }
  }

  return {
    commandCode,
    aySeq: fields.AY || "0",
    fields,
  };
}

async function processSip2Message(rawMessage, actor = {}) {
  const parsed = parseSip2Message(rawMessage);
  const { commandCode, aySeq, fields } = parsed;
  const nowSip2 = formatSip2Timestamp();
  const institutionId = fields.AO || "LIBRARIUM";

  if (commandCode === "93") {
    const ok = fields.CN !== undefined ? "1" : "1";
    const rawResponse = formatSip2Response("94", ok, [], aySeq);
    return {
      command_code: commandCode,
      raw_request: rawMessage,
      raw_response: rawResponse,
      parsed_request: parsed,
      parsed_response: { ok: ok === "1", message: "SIP2 session authenticated" },
      checksum: rawResponse.slice(-4),
    };
  }

  if (commandCode === "63") {
    const patronCode = normStr(fields.AA);
    if (!patronCode) {
      const rawResponse = formatSip2Response(
        "64",
        `YYYY          001${nowSip2}000000000000000000000000`,
        [
          { tag: "AO", value: institutionId },
          { tag: "AA", value: "" },
          { tag: "BL", value: "N" },
          { tag: "AF", value: "Missing patron identifier (AA)" },
        ],
        aySeq
      );
      return {
        command_code: commandCode,
        raw_request: rawMessage,
        raw_response: rawResponse,
        parsed_request: parsed,
        parsed_response: { valid_patron: false },
        checksum: rawResponse.slice(-4),
      };
    }

    const [[member]] = await db.query(
      `
      SELECT m.*, mt.max_active_loans, mt.max_fine_cap_paise
      FROM members m
      LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
      WHERE (m.member_code = ? OR m.id = ?) AND m.deleted_at IS NULL
      LIMIT 1
      `,
      [patronCode, Number(patronCode) || 0]
    );

    if (!member) {
      const rawResponse = formatSip2Response(
        "64",
        `YYYY          001${nowSip2}000000000000000000000000`,
        [
          { tag: "AO", value: institutionId },
          { tag: "AA", value: patronCode },
          { tag: "BL", value: "N" },
          { tag: "AF", value: "Patron not found" },
        ],
        aySeq
      );
      return {
        command_code: commandCode,
        raw_request: rawMessage,
        raw_response: rawResponse,
        parsed_request: parsed,
        parsed_response: { valid_patron: false, reason: "NOT_FOUND" },
        checksum: rawResponse.slice(-4),
      };
    }

    const [[loanStats]] = await db.query(
      `
      SELECT
        COUNT(*) AS charged_count,
        SUM(CASE WHEN due_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_count
      FROM borrowings
      WHERE member_id = ? AND status IN ('Issued', 'ISSUED', 'OVERDUE')
      `,
      [member.id]
    );
    const [[fineStats]] = await db.query(
      `
      SELECT
        COUNT(*) AS fine_count,
        COALESCE(SUM(GREATEST(assessed_paise - paid_paise - waived_paise, 0)), 0) AS unpaid_paise
      FROM fines
      WHERE member_id = ? AND status IN ('PENDING', 'UNPAID', 'PARTIAL')
      `,
      [member.id]
    );
    const [[holdStats]] = await db.query(
      `
      SELECT COUNT(*) AS hold_count
      FROM reservations
      WHERE member_id = ? AND status IN ('QUEUED', 'READY')
      `,
      [member.id]
    );

    const chargedCount = Number(loanStats?.charged_count || 0);
    const overdueCount = Number(loanStats?.overdue_count || 0);
    const holdCount = Number(holdStats?.hold_count || 0);
    const fineCount = Number(fineStats?.fine_count || 0);
    const unpaidPaise = Number(fineStats?.unpaid_paise || 0);
    const isBlocked = String(member.status || "ACTIVE").toUpperCase() !== "ACTIVE";
    const patronStatus = isBlocked ? "YYYY          " : "  Y           ";

    const countsBlock =
      String(holdCount).padStart(4, "0") +
      String(overdueCount).padStart(4, "0") +
      String(chargedCount).padStart(4, "0") +
      String(fineCount).padStart(4, "0") +
      "0000" +
      "0000";

    const feeAmount = (unpaidPaise / 100).toFixed(2);
    const rawResponse = formatSip2Response(
      "64",
      `${patronStatus}001${nowSip2}${countsBlock}`,
      [
        { tag: "AO", value: institutionId },
        { tag: "AA", value: member.member_code || String(member.id) },
        { tag: "AE", value: member.full_name },
        { tag: "BL", value: "Y" },
        { tag: "CQ", value: "Y" },
        { tag: "BH", value: "INR" },
        { tag: "BV", value: feeAmount },
        {
          tag: "AF",
          value: isBlocked
            ? `Patron status is ${member.status}`
            : `Active patron (${chargedCount} active loans)`,
        },
      ],
      aySeq
    );

    return {
      command_code: commandCode,
      raw_request: rawMessage,
      raw_response: rawResponse,
      parsed_request: parsed,
      parsed_response: {
        valid_patron: true,
        member_id: member.id,
        member_code: member.member_code,
        full_name: member.full_name,
        status: member.status,
        active_loans: chargedCount,
        overdue_loans: overdueCount,
        unpaid_fines_inr: feeAmount,
      },
      checksum: rawResponse.slice(-4),
    };
  }

  if (commandCode === "11") {
    const patronCode = normStr(fields.AA);
    const itemBarcode = normStr(fields.AB);

    if (!patronCode || !itemBarcode) {
      const rawResponse = formatSip2Response(
        "12",
        `0NNY${nowSip2}`,
        [
          { tag: "AO", value: institutionId },
          { tag: "AA", value: patronCode || "" },
          { tag: "AB", value: itemBarcode || "" },
          { tag: "AF", value: "Patron (AA) and item barcode (AB) are required" },
        ],
        aySeq
      );
      return {
        command_code: commandCode,
        raw_request: rawMessage,
        raw_response: rawResponse,
        parsed_request: parsed,
        parsed_response: { ok: false, reason: "MISSING_IDENTIFIERS" },
        checksum: rawResponse.slice(-4),
      };
    }

    const checkoutResult = await db.withTransaction(async (conn) => {
      const [[member]] = await conn.query(
        `
        SELECT m.*, mt.max_active_loans, mt.loan_days, mt.fine_per_day_paise
        FROM members m
        LEFT JOIN membership_tiers mt ON mt.id = m.tier_id
        WHERE (m.member_code = ? OR m.id = ?) AND m.deleted_at IS NULL
        LIMIT 1
        FOR UPDATE
        `,
        [patronCode, Number(patronCode) || 0]
      );

      if (!member) {
        return { ok: false, message: "Patron not found" };
      }
      if (String(member.status || "ACTIVE").toUpperCase() !== "ACTIVE") {
        return { ok: false, message: `Patron account is ${member.status}` };
      }

      const [[loanCountRow]] = await conn.query(
        "SELECT COUNT(*) AS cnt FROM borrowings WHERE member_id = ? AND status IN ('Issued', 'ISSUED', 'OVERDUE')",
        [member.id]
      );
      const maxLoans = Number(member.max_active_loans ?? 3);
      if (Number(loanCountRow?.cnt || 0) >= maxLoans) {
        return { ok: false, message: `Patron loan limit (${maxLoans}) reached` };
      }

      const [[copy]] = await conn.query(
        `
        SELECT bc.*, bk.title AS book_title, bk.is_reference_only, bk.deleted_at AS book_deleted_at
        FROM book_copies bc
        JOIN books bk ON bk.id = bc.book_id
        WHERE bc.barcode = ?
        FOR UPDATE
        `,
        [itemBarcode]
      );

      if (!copy || copy.book_deleted_at) {
        return { ok: false, message: "Item barcode not found" };
      }
      if (copy.is_reference_only) {
        return { ok: false, title: copy.book_title, message: "Reference-only item cannot be checked out" };
      }
      if (copy.status !== "AVAILABLE") {
        return { ok: false, title: copy.book_title, message: `Item is currently ${copy.status}` };
      }

      const loanDays = Number(member.loan_days ?? 14);
      const dueDateObj = new Date(Date.now() + loanDays * 86400000);
      const dueDateStr = dueDateObj.toISOString().slice(0, 10);
      const fineRate = Number(member.fine_per_day_paise ?? 500);

      const [insertRes] = await conn.query(
        `
        INSERT INTO borrowings (
          member_id, book_id, copy_id, branch_id, issued_by_user_id,
          issue_date, due_date, status, fine_rate_snapshot_paise, notes
        ) VALUES (?, ?, ?, ?, ?, CURDATE(), ?, 'ISSUED', ?, 'SIP2 Kiosk Checkout')
        `,
        [
          member.id,
          copy.book_id,
          copy.id,
          copy.branch_id || member.home_branch_id || 1,
          actor.userId ?? 1,
          dueDateStr,
          fineRate,
        ]
      );

      await conn.query("UPDATE book_copies SET status = 'ISSUED' WHERE id = ?", [
        copy.id,
      ]);
      await conn.query(
        `
        UPDATE books
        SET available = (
          SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'AVAILABLE'
        )
        WHERE id = ?
        `,
        [copy.book_id, copy.book_id]
      );

      await recordAudit(
        {
          actorUserId: actor.userId ?? null,
          actorRole: actor.role ?? "SIP2_KIOSK",
          action: "SIP2_CHECKOUT",
          entityType: "borrowings",
          entityId: String(insertRes.insertId),
          after: {
            member_id: member.id,
            copy_id: copy.id,
            barcode: itemBarcode,
            due_date: dueDateStr,
          },
          ipAddress: actor.ipAddress ?? null,
          requestId: actor.requestId ?? null,
        },
        conn
      );

      return {
        ok: true,
        borrowing_id: insertRes.insertId,
        member_code: member.member_code || String(member.id),
        title: copy.book_title,
        due_date: dueDateStr,
        message: "Checkout completed",
      };
    });

    const okFlag = checkoutResult.ok ? "1" : "0";
    const rawResponse = formatSip2Response(
      "12",
      `${okFlag}N${checkoutResult.ok ? "Y" : "N"}${checkoutResult.ok ? "Y" : "N"}${nowSip2}`,
      [
        { tag: "AO", value: institutionId },
        { tag: "AA", value: checkoutResult.member_code || patronCode },
        { tag: "AB", value: itemBarcode },
        ...(checkoutResult.title ? [{ tag: "AJ", value: checkoutResult.title }] : []),
        ...(checkoutResult.due_date ? [{ tag: "AH", value: checkoutResult.due_date }] : []),
        { tag: "AF", value: checkoutResult.message },
      ],
      aySeq
    );

    return {
      command_code: commandCode,
      raw_request: rawMessage,
      raw_response: rawResponse,
      parsed_request: parsed,
      parsed_response: checkoutResult,
      checksum: rawResponse.slice(-4),
    };
  }

  if (commandCode === "09") {
    const itemBarcode = normStr(fields.AB);
    if (!itemBarcode) {
      const rawResponse = formatSip2Response(
        "10",
        `0NNY${nowSip2}`,
        [
          { tag: "AO", value: institutionId },
          { tag: "AB", value: "" },
          { tag: "AF", value: "Item barcode (AB) is required" },
        ],
        aySeq
      );
      return {
        command_code: commandCode,
        raw_request: rawMessage,
        raw_response: rawResponse,
        parsed_request: parsed,
        parsed_response: { ok: false, reason: "MISSING_BARCODE" },
        checksum: rawResponse.slice(-4),
      };
    }

    const checkinResult = await db.withTransaction(async (conn) => {
      const [[copy]] = await conn.query(
        `
        SELECT bc.*, bk.title AS book_title
        FROM book_copies bc
        JOIN books bk ON bk.id = bc.book_id
        WHERE bc.barcode = ?
        FOR UPDATE
        `,
        [itemBarcode]
      );

      if (!copy) {
        return { ok: false, message: "Item barcode not found" };
      }

      const [[borrow]] = await conn.query(
        `
        SELECT b.*, m.member_code
        FROM borrowings b
        JOIN members m ON m.id = b.member_id
        WHERE b.copy_id = ? AND b.status IN ('Issued', 'ISSUED', 'OVERDUE')
        ORDER BY b.id DESC
        LIMIT 1
        FOR UPDATE
        `,
        [copy.id]
      );

      if (!borrow) {
        return {
          ok: false,
          title: copy.book_title,
          location: copy.shelf_location || "MAIN",
          message: "No active borrowing found for item",
        };
      }

      await conn.query(
        `
        UPDATE borrowings
        SET status = 'Returned', return_date = CURDATE(),
            return_condition = 'GOOD', returned_by_user_id = ?
        WHERE id = ?
        `,
        [actor.userId ?? 1, borrow.id]
      );

      await conn.query("UPDATE book_copies SET status = 'AVAILABLE' WHERE id = ?", [
        copy.id,
      ]);
      await conn.query(
        `
        UPDATE books
        SET available = (
          SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'AVAILABLE'
        )
        WHERE id = ?
        `,
        [copy.book_id, copy.book_id]
      );

      await recordAudit(
        {
          actorUserId: actor.userId ?? null,
          actorRole: actor.role ?? "SIP2_KIOSK",
          action: "SIP2_CHECKIN",
          entityType: "borrowings",
          entityId: String(borrow.id),
          after: { copy_id: copy.id, barcode: itemBarcode, status: "Returned" },
          ipAddress: actor.ipAddress ?? null,
          requestId: actor.requestId ?? null,
        },
        conn
      );

      return {
        ok: true,
        borrowing_id: borrow.id,
        member_code: borrow.member_code || String(borrow.member_id),
        title: copy.book_title,
        location: copy.shelf_location || "MAIN",
        message: "Checkin completed",
      };
    });

    const okFlag = checkinResult.ok ? "1" : "0";
    const rawResponse = formatSip2Response(
      "10",
      `${okFlag}${checkinResult.ok ? "Y" : "N"}N${checkinResult.ok ? "N" : "Y"}${nowSip2}`,
      [
        { tag: "AO", value: institutionId },
        { tag: "AB", value: itemBarcode },
        ...(checkinResult.location ? [{ tag: "AQ", value: checkinResult.location }] : []),
        ...(checkinResult.title ? [{ tag: "AJ", value: checkinResult.title }] : []),
        ...(checkinResult.member_code ? [{ tag: "AA", value: checkinResult.member_code }] : []),
        { tag: "AF", value: checkinResult.message },
      ],
      aySeq
    );

    return {
      command_code: commandCode,
      raw_request: rawMessage,
      raw_response: rawResponse,
      parsed_request: parsed,
      parsed_response: checkinResult,
      checksum: rawResponse.slice(-4),
    };
  }

  if (commandCode === "17") {
    const itemBarcode = normStr(fields.AB);
    if (!itemBarcode) {
      const rawResponse = formatSip2Response(
        "18",
        `010201${nowSip2}`,
        [
          { tag: "AB", value: "" },
          { tag: "AF", value: "Item barcode (AB) is required" },
        ],
        aySeq
      );
      return {
        command_code: commandCode,
        raw_request: rawMessage,
        raw_response: rawResponse,
        parsed_request: parsed,
        parsed_response: { found: false },
        checksum: rawResponse.slice(-4),
      };
    }

    const [[copy]] = await db.query(
      `
      SELECT
        bc.*,
        bk.title AS book_title,
        bk.author AS book_author,
        br.name AS branch_name,
        (
          SELECT DATE_FORMAT(b.due_date, '%Y-%m-%d')
          FROM borrowings b
          WHERE b.copy_id = bc.id AND b.status IN ('Issued', 'ISSUED', 'OVERDUE')
          ORDER BY b.id DESC
          LIMIT 1
        ) AS active_due_date
      FROM book_copies bc
      JOIN books bk ON bk.id = bc.book_id
      LEFT JOIN branches br ON br.id = bc.branch_id
      WHERE bc.barcode = ?
      LIMIT 1
      `,
      [itemBarcode]
    );

    if (!copy) {
      const rawResponse = formatSip2Response(
        "18",
        `010201${nowSip2}`,
        [
          { tag: "AB", value: itemBarcode },
          { tag: "AF", value: "Item not found" },
        ],
        aySeq
      );
      return {
        command_code: commandCode,
        raw_request: rawMessage,
        raw_response: rawResponse,
        parsed_request: parsed,
        parsed_response: { found: false },
        checksum: rawResponse.slice(-4),
      };
    }

    const statusCodeMap = {
      AVAILABLE: "03",
      ISSUED: "04",
      RESERVED: "08",
      IN_TRANSIT: "10",
    };
    const circStatus = statusCodeMap[copy.status] || "01";
    const location = copy.shelf_location || copy.branch_name || "MAIN";

    const rawResponse = formatSip2Response(
      "18",
      `${circStatus}0201${nowSip2}`,
      [
        { tag: "AB", value: copy.barcode },
        { tag: "AJ", value: copy.book_title },
        { tag: "AQ", value: location },
        ...(copy.active_due_date ? [{ tag: "AH", value: copy.active_due_date }] : []),
        ...(copy.branch_name ? [{ tag: "BG", value: copy.branch_name }] : []),
        { tag: "AF", value: `Status: ${copy.status}` },
      ],
      aySeq
    );

    return {
      command_code: commandCode,
      raw_request: rawMessage,
      raw_response: rawResponse,
      parsed_request: parsed,
      parsed_response: {
        found: true,
        barcode: copy.barcode,
        title: copy.book_title,
        status: copy.status,
        circulation_status: circStatus,
        location,
        due_date: copy.active_due_date || null,
      },
      checksum: rawResponse.slice(-4),
    };
  }

  throw new AppError(`Unsupported SIP2 command code: ${commandCode}`, 400, {
    code: "UNSUPPORTED_SIP2_COMMAND",
  });
}

// ==========================================
// 6. DPDP / GDPR Member Compliance
// ==========================================

async function listComplianceRequests() {
  const [rows] = await db.query(
    `
    SELECT
      cr.*,
      m.full_name AS member_name,
      m.member_code,
      u.full_name AS requested_by_name
    FROM compliance_requests cr
    LEFT JOIN members m ON m.id = cr.member_id
    LEFT JOIN users u ON u.id = cr.requested_by_user_id
    ORDER BY cr.id DESC
    LIMIT 100
    `
  );
  return rows;
}

async function exportMemberComplianceBundle(memberId, actor = {}) {
  const id = parsePositiveId(memberId, "member id");
  const [[member]] = await db.query("SELECT * FROM members WHERE id = ?", [id]);
  if (!member) {
    throw new AppError("Member not found", 404, { code: "MEMBER_NOT_FOUND" });
  }

  const [
    memberCards,
    borrowings,
    fines,
    payments,
    spaceBookings,
    eventRegistrations,
  ] = await Promise.all([
    safeListQuery(
      db,
      "SELECT * FROM member_cards WHERE member_id = ? ORDER BY id DESC",
      [id]
    ),
    safeListQuery(
      db,
      "SELECT * FROM borrowings WHERE member_id = ? ORDER BY id DESC",
      [id]
    ),
    safeListQuery(
      db,
      "SELECT * FROM fines WHERE member_id = ? ORDER BY id DESC",
      [id]
    ),
    safeListQuery(
      db,
      "SELECT * FROM payments WHERE member_id = ? ORDER BY id DESC",
      [id]
    ),
    safeListQuery(
      db,
      "SELECT * FROM space_bookings WHERE member_id = ? ORDER BY id DESC",
      [id]
    ),
    safeListQuery(
      db,
      "SELECT * FROM event_registrations WHERE member_id = ? ORDER BY id DESC",
      [id]
    ),
  ]);

  const [reqRes] = await db.query(
    `
    INSERT INTO compliance_requests (
      member_id, request_type, status, requested_by_user_id, notes, completed_at
    ) VALUES (?, 'EXPORT', 'COMPLETED', ?, ?, NOW())
    `,
    [id, actor.userId ?? null, "DPDP/GDPR portable member data export"]
  );

  await recordAudit({
    actorUserId: actor.userId ?? null,
    actorRole: actor.role ?? null,
    action: "COMPLIANCE_MEMBER_EXPORTED",
    entityType: "members",
    entityId: String(id),
    after: { compliance_request_id: reqRes.insertId },
    ipAddress: actor.ipAddress ?? null,
    requestId: actor.requestId ?? null,
  });

  return {
    exported_at: new Date().toISOString(),
    compliance_request_id: reqRes.insertId,
    member,
    member_cards: memberCards,
    borrowings,
    fines,
    payments,
    space_bookings: spaceBookings,
    event_registrations: eventRegistrations,
  };
}

async function anonymizeMember(memberId, payload = {}, actor = {}) {
  const id = parsePositiveId(memberId, "member id");
  const notes = normStr(payload?.notes) || "DPDP/GDPR Right-to-Erasure anonymization";

  return db.withTransaction(async (conn) => {
    const [[member]] = await conn.query(
      "SELECT * FROM members WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!member) {
      throw new AppError("Member not found", 404, { code: "MEMBER_NOT_FOUND" });
    }

    const [[activeLoanRow]] = await conn.query(
      `
      SELECT COUNT(*) AS cnt
      FROM borrowings
      WHERE member_id = ? AND status IN ('Issued', 'ISSUED', 'OVERDUE')
      `,
      [id]
    );
    if (Number(activeLoanRow?.cnt || 0) > 0) {
      throw new AppError(
        "Cannot anonymize member with active or overdue borrowings",
        409,
        { code: "COMPLIANCE_BLOCKED" }
      );
    }

    const [[unpaidFineRow]] = await conn.query(
      `
      SELECT COUNT(*) AS cnt
      FROM fines
      WHERE member_id = ? AND status IN ('PENDING', 'UNPAID', 'PARTIAL')
      `,
      [id]
    );
    if (Number(unpaidFineRow?.cnt || 0) > 0) {
      throw new AppError(
        "Cannot anonymize member with unpaid or partial fines",
        409,
        { code: "COMPLIANCE_BLOCKED" }
      );
    }

    const scrubbedName = `Anonymized Patron #${id}`;
    const scrubbedEmail = `anon-${id}@redacted.local`;

    await conn.query(
      `
      UPDATE members
      SET full_name = ?, email = ?, phone = NULL, address = NULL, status = 'SUSPENDED'
      WHERE id = ?
      `,
      [scrubbedName, scrubbedEmail, id]
    );

    try {
      await conn.query(
        `
        UPDATE member_cards
        SET status = 'REVOKED', revoked_at = NOW(), revoke_reason = 'DPDP/GDPR Anonymization'
        WHERE member_id = ? AND status = 'ACTIVE'
        `,
        [id]
      );
    } catch (err) {
      if (err?.code !== "ER_NO_SUCH_TABLE" && err?.errno !== 1146) {
        throw err;
      }
    }

    const [reqRes] = await conn.query(
      `
      INSERT INTO compliance_requests (
        member_id, request_type, status, requested_by_user_id, notes, completed_at
      ) VALUES (?, 'ANONYMIZE', 'COMPLETED', ?, ?, NOW())
      `,
      [id, actor.userId ?? null, notes]
    );

    await recordAudit(
      {
        actorUserId: actor.userId ?? null,
        actorRole: actor.role ?? null,
        action: "COMPLIANCE_MEMBER_ANONYMIZED",
        entityType: "members",
        entityId: String(id),
        before: {
          full_name: member.full_name,
          email: member.email,
          status: member.status,
        },
        after: {
          full_name: scrubbedName,
          email: scrubbedEmail,
          status: "SUSPENDED",
          compliance_request_id: reqRes.insertId,
        },
        ipAddress: actor.ipAddress ?? null,
        requestId: actor.requestId ?? null,
      },
      conn
    );

    return {
      anonymized: true,
      member_id: id,
      full_name: scrubbedName,
      email: scrubbedEmail,
      status: "SUSPENDED",
      compliance_request_id: reqRes.insertId,
    };
  });
}

// ==========================================
// 7. Typo-Tolerant Smart Search, OCR ISBN & Demand Forecasting
// ==========================================

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance supporting
 * insertions, deletions, substitutions, and adjacent transpositions.
 */
function damerauLevenshtein(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        s[i - 1] === t[j - 2] &&
        s[i - 2] === t[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function tokenizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

async function smartSearchCatalog(rawQuery) {
  const startedAt = Date.now();
  const queryText = String(rawQuery || "").trim();
  const queryTokens = tokenizeText(queryText);

  if (queryTokens.length === 0) {
    return {
      query: queryText,
      mode: "TYPO_TOLERANT",
      latency_ms: 0,
      total: 0,
      results: [],
    };
  }

  const [books] = await db.query(
    `
    SELECT
      id, public_id, title, author, category, isbn, isbn_10, isbn_13,
      quantity, available, published_year, call_number, format
    FROM books
    WHERE deleted_at IS NULL
    `
  );

  const normalizedFullQuery = queryTokens.join(" ");
  const queryIsbnCompact = normalizeIsbn(queryText);
  const scored = [];

  for (const book of books) {
    let score = 0;
    const matchedTerms = [];

    const fieldSources = [
      { field: "title", tokens: tokenizeText(book.title), weight: 1.4 },
      { field: "author", tokens: tokenizeText(book.author), weight: 1.2 },
      { field: "category", tokens: tokenizeText(book.category), weight: 1.0 },
      {
        field: "isbn",
        tokens: [
          normalizeIsbn(book.isbn).toLowerCase(),
          normalizeIsbn(book.isbn_10).toLowerCase(),
          normalizeIsbn(book.isbn_13).toLowerCase(),
        ].filter(Boolean),
        weight: 1.6,
      },
    ];

    const titleNorm = tokenizeText(book.title).join(" ");
    if (titleNorm && titleNorm.includes(normalizedFullQuery)) {
      score += 35;
    }

    if (
      queryIsbnCompact.length >= 10 &&
      [book.isbn, book.isbn_10, book.isbn_13]
        .map((x) => normalizeIsbn(x))
        .includes(queryIsbnCompact)
    ) {
      score += 60;
      matchedTerms.push({
        query_token: queryIsbnCompact,
        matched_token: queryIsbnCompact,
        field: "isbn",
        distance: 0,
      });
    }

    for (const qToken of queryTokens) {
      let bestTokenScore = 0;
      let bestMatch = null;

      for (const src of fieldSources) {
        for (const fToken of src.tokens) {
          if (fToken === qToken) {
            const pts = Math.round(25 * src.weight);
            if (pts > bestTokenScore) {
              bestTokenScore = pts;
              bestMatch = {
                query_token: qToken,
                matched_token: fToken,
                field: src.field,
                distance: 0,
              };
            }
          } else if (qToken.length >= 2 && fToken.startsWith(qToken)) {
            const pts = Math.round(18 * src.weight);
            if (pts > bestTokenScore) {
              bestTokenScore = pts;
              bestMatch = {
                query_token: qToken,
                matched_token: fToken,
                field: src.field,
                distance: 0,
              };
            }
          } else if (qToken.length >= 3 && fToken.includes(qToken)) {
            const pts = Math.round(14 * src.weight);
            if (pts > bestTokenScore) {
              bestTokenScore = pts;
              bestMatch = {
                query_token: qToken,
                matched_token: fToken,
                field: src.field,
                distance: 0,
              };
            }
          } else if (
            qToken.length >= 3 &&
            Math.abs(fToken.length - qToken.length) <= 2
          ) {
            const maxDist = qToken.length <= 4 ? 1 : 2;
            const dist = damerauLevenshtein(qToken, fToken);
            if (dist <= maxDist) {
              const basePts = dist === 1 ? 16 : 9;
              const pts = Math.round(basePts * src.weight);
              if (pts > bestTokenScore) {
                bestTokenScore = pts;
                bestMatch = {
                  query_token: qToken,
                  matched_token: fToken,
                  field: src.field,
                  distance: dist,
                };
              }
            }
          }
        }
      }

      if (bestTokenScore > 0 && bestMatch) {
        score += bestTokenScore;
        matchedTerms.push(bestMatch);
      }
    }

    if (score > 0) {
      scored.push({
        ...book,
        score,
        matched_terms: matchedTerms,
      });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.available || 0) - Number(a.available || 0) ||
      a.id - b.id
  );

  const results = scored.slice(0, 25);
  const latencyMs = Math.max(1, Date.now() - startedAt);

  try {
    await db.query(
      `
      INSERT INTO ai_search_logs (query_text, mode, result_count, latency_ms)
      VALUES (?, 'TYPO_TOLERANT', ?, ?)
      `,
      [queryText.slice(0, 255), results.length, latencyMs]
    );
  } catch (err) {
    if (err?.code !== "ER_NO_SUCH_TABLE" && err?.errno !== 1146) {
      throw err;
    }
  }

  return {
    query: queryText,
    mode: "TYPO_TOLERANT",
    latency_ms: latencyMs,
    total: results.length,
    results,
  };
}

async function parseOcrIsbns(rawText) {
  const text = String(rawText || "");
  if (!text.trim()) {
    return { valid_isbns: [], existing_matches: [] };
  }

  const candidateRegex = /(?:ISBN(?:-1[03])?:?[ \t]*)?([0-9][0-9 \t-]{8,18}[0-9Xx])/g;
  const seenNormalized = new Set();
  const validIsbns = [];

  let match;
  while ((match = candidateRegex.exec(text)) !== null) {
    const rawCandidate = match[1].trim();
    const check = validateIsbn(rawCandidate);
    if (!check.valid) continue;

    const dedupeKey = check.isbn13 || check.normalized;
    if (seenNormalized.has(dedupeKey)) continue;
    seenNormalized.add(dedupeKey);

    validIsbns.push({
      raw: rawCandidate,
      normalized: check.normalized,
      format: check.format,
      isbn10: check.isbn10,
      isbn13: check.isbn13,
    });
  }

  if (validIsbns.length === 0) {
    return { valid_isbns: [], existing_matches: [] };
  }

  const lookupTokens = new Set();
  for (const item of validIsbns) {
    if (item.normalized) lookupTokens.add(item.normalized);
    if (item.isbn10) lookupTokens.add(item.isbn10);
    if (item.isbn13) lookupTokens.add(item.isbn13);
  }
  const tokenList = Array.from(lookupTokens);
  const placeholders = tokenList.map(() => "?").join(", ");

  const [existingMatches] = await db.query(
    `
    SELECT id, title, author, category, isbn, isbn_10, isbn_13, quantity, available
    FROM books
    WHERE deleted_at IS NULL
      AND (
        REPLACE(REPLACE(UPPER(COALESCE(isbn, '')), '-', ''), ' ', '') IN (${placeholders})
        OR UPPER(COALESCE(isbn_10, '')) IN (${placeholders})
        OR UPPER(COALESCE(isbn_13, '')) IN (${placeholders})
      )
    `,
    [...tokenList, ...tokenList, ...tokenList]
  );

  return {
    valid_isbns: validIsbns,
    existing_matches: existingMatches,
  };
}

async function getDemandForecast() {
  const [books] = await db.query(
    `
    SELECT id, title, author, category, isbn, isbn_13, quantity, available
    FROM books
    WHERE deleted_at IS NULL
    `
  );

  const [borrowRows, holdRows, acqRows] = await Promise.all([
    safeListQuery(
      db,
      `
      SELECT book_id, COUNT(*) AS borrows_90d
      FROM borrowings
      WHERE issue_date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
      GROUP BY book_id
      `
    ),
    safeListQuery(
      db,
      `
      SELECT book_id, COUNT(*) AS active_holds
      FROM reservations
      WHERE status IN ('QUEUED', 'READY')
      GROUP BY book_id
      `
    ),
    safeListQuery(
      db,
      `
      SELECT title, isbn, SUM(upvotes) AS total_votes
      FROM acquisition_requests
      WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ORDERED')
      GROUP BY title, isbn
      `
    ),
  ]);

  const borrowsByBook = new Map(
    borrowRows.map((r) => [Number(r.book_id), Number(r.borrows_90d || 0)])
  );
  const holdsByBook = new Map(
    holdRows.map((r) => [Number(r.book_id), Number(r.active_holds || 0)])
  );

  const votesByIsbn = new Map();
  const votesByTitle = new Map();
  for (const r of acqRows) {
    const votes = Number(r.total_votes || 0);
    if (r.isbn) {
      const norm = normalizeIsbn(r.isbn);
      votesByIsbn.set(norm, (votesByIsbn.get(norm) || 0) + votes);
    }
    if (r.title) {
      const key = String(r.title).trim().toLowerCase();
      votesByTitle.set(key, (votesByTitle.get(key) || 0) + votes);
    }
  }

  const recommendations = books.map((book) => {
    const borrows90d = borrowsByBook.get(Number(book.id)) || 0;
    const activeHolds = holdsByBook.get(Number(book.id)) || 0;
    const isbnVotes =
      (book.isbn_13 && votesByIsbn.get(normalizeIsbn(book.isbn_13))) ||
      (book.isbn && votesByIsbn.get(normalizeIsbn(book.isbn))) ||
      0;
    const titleVotes =
      (book.title && votesByTitle.get(String(book.title).trim().toLowerCase())) ||
      0;
    const acquisitionVotes = Math.max(isbnVotes, titleVotes);

    const totalCopies = Math.max(0, Number(book.quantity || 0));
    const availableCopies = Math.max(0, Number(book.available || 0));
    const stockoutPenalty =
      availableCopies === 0 && (borrows90d > 0 || activeHolds > 0) ? 2.5 : 0;

    const demandIndex = Number(
      (
        borrows90d * 1.5 +
        activeHolds * 3.0 +
        acquisitionVotes * 2.0 +
        stockoutPenalty
      ).toFixed(2)
    );

    const targetCopies =
      Math.ceil(borrows90d / 5) + activeHolds + Math.floor(acquisitionVotes / 2);
    let recommendedAdditionalCopies =
      demandIndex > 0 ? Math.max(0, targetCopies - totalCopies) : 0;
    if (
      activeHolds > availableCopies &&
      recommendedAdditionalCopies === 0 &&
      availableCopies === 0
    ) {
      recommendedAdditionalCopies = Math.max(1, activeHolds - availableCopies);
    }

    return {
      book_id: book.id,
      title: book.title,
      author: book.author,
      category: book.category,
      isbn: book.isbn_13 || book.isbn,
      total_copies: totalCopies,
      available_copies: availableCopies,
      borrows_90d: borrows90d,
      active_holds: activeHolds,
      acquisition_votes: acquisitionVotes,
      demand_index: demandIndex,
      recommended_additional_copies: recommendedAdditionalCopies,
    };
  });

  recommendations.sort(
    (a, b) =>
      b.demand_index - a.demand_index ||
      b.recommended_additional_copies - a.recommended_additional_copies ||
      b.borrows_90d - a.borrows_90d ||
      a.book_id - b.book_id
  );

  return {
    generated_at: new Date().toISOString(),
    horizon_days: 90,
    recommendations: recommendations.slice(0, 25),
  };
}

module.exports = {
  getTelemetrySnapshot,
  listSsoProviders,
  createSsoProvider,
  toggleSsoProvider,
  listWebhooks,
  createWebhook,
  toggleWebhook,
  deleteWebhook,
  testWebhook,
  dispatchWebhookEvent,
  computeWebhookSignature,
  exportDublinCoreXml,
  exportMarc21Json,
  importCatalogStandards,
  computeSip2Checksum,
  formatSip2Response,
  parseSip2Message,
  processSip2Message,
  listComplianceRequests,
  exportMemberComplianceBundle,
  anonymizeMember,
  damerauLevenshtein,
  smartSearchCatalog,
  parseOcrIsbns,
  getDemandForecast,
};
