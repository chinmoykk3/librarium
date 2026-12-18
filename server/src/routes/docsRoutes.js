const fs = require("fs");
const path = require("path");
const express = require("express");

const OPENAPI_YAML_PATH = path.resolve(__dirname, "../docs/openapi.yaml");

function stripInlineComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && line[i - 1] !== "\\") {
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1])) {
        return line.slice(0, i);
      }
    }
  }
  return line;
}

function splitKeyValue(text) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && text[i - 1] !== "\\") {
      inDouble = !inDouble;
    } else if (ch === ":" && !inSingle && !inDouble) {
      if (i === text.length - 1 || /\s/.test(text[i + 1])) {
        return [text.slice(0, i).trim(), text.slice(i + 1).trim()];
      }
    }
  }
  return null;
}

function parseScalar(raw) {
  const value = raw.trim();
  if (value === "" || value === "null" || value === "~") return null;
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "[]") return [];
  if (value === "{}") return {};

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    if (value.startsWith('"')) {
      try {
        return JSON.parse(value);
      } catch {
        return value.slice(1, -1);
      }
    }
    return value.slice(1, -1);
  }

  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let current = "";
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < inner.length; i += 1) {
      const ch = inner[i];
      if (ch === "'" && !inDouble) inSingle = !inSingle;
      else if (ch === '"' && !inSingle && inner[i - 1] !== "\\") inDouble = !inDouble;
      if (ch === "," && !inSingle && !inDouble) {
        items.push(parseScalar(current));
        current = "";
      } else {
        current += ch;
      }
    }
    if (current.trim() !== "") {
      items.push(parseScalar(current));
    }
    return items;
  }

  if (/^-?\d+(\.\d+)?$/.test(value)) {
    return Number(value);
  }

  return value;
}

function unquoteKey(rawKey) {
  const trimmed = rawKey.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * Lightweight deterministic YAML subset parser for OpenAPI 3.1 documents.
 */
function parseSimpleYaml(yamlText) {
  const rawLines = String(yamlText).split(/\r?\n/);
  const lines = [];

  for (const rawLine of rawLines) {
    const withoutComment = stripInlineComment(rawLine);
    if (!withoutComment.trim()) continue;
    const indent = withoutComment.match(/^\s*/)[0].length;
    lines.push({
      indent,
      text: withoutComment.trim(),
    });
  }

  if (lines.length === 0) return {};

  const root = lines[0].text.startsWith("- ") ? [] : {};
  const stack = [{ indent: -1, container: root }];

  for (let i = 0; i < lines.length; i += 1) {
    const { indent, text } = lines[i];
    const nextLine = lines[i + 1] || null;

    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }

    const parent = stack[stack.length - 1].container;

    if (text === "-" || text.startsWith("- ")) {
      if (!Array.isArray(parent)) {
        throw new Error(`YAML sequence item under non-array near: ${text}`);
      }
      const itemText = text === "-" ? "" : text.slice(2).trim();
      if (!itemText) {
        const nextIsSeq = nextLine && nextLine.text.startsWith("- ");
        const child = nextIsSeq ? [] : {};
        parent.push(child);
        stack.push({ indent, container: child });
        continue;
      }

      const kv = splitKeyValue(itemText);
      if (kv) {
        const [rawKey, rawVal] = kv;
        const key = unquoteKey(rawKey);
        const obj = {};
        parent.push(obj);
        // Subsequent properties for this sequence object are aligned at indent + 2
        stack.push({ indent, container: obj });

        if (rawVal === "") {
          const nextIsSeq =
            nextLine &&
            nextLine.indent > indent &&
            (nextLine.text === "-" || nextLine.text.startsWith("- "));
          const nested = nextIsSeq ? [] : {};
          obj[key] = nested;
          stack.push({ indent: indent + 2, container: nested });
        } else {
          obj[key] = parseScalar(rawVal);
        }
      } else {
        parent.push(parseScalar(itemText));
      }
      continue;
    }

    const kv = splitKeyValue(text);
    if (!kv) {
      throw new Error(`Invalid YAML line near: ${text}`);
    }

    const [rawKey, rawVal] = kv;
    const key = unquoteKey(rawKey);

    if (rawVal === "") {
      const nextIsSeq =
        nextLine &&
        nextLine.indent >= indent &&
        (nextLine.text === "-" || nextLine.text.startsWith("- "));
      const child = nextIsSeq ? [] : {};
      parent[key] = child;
      stack.push({ indent, container: child });
    } else {
      parent[key] = parseScalar(rawVal);
    }
  }

  return root;
}

let cachedSpec = null;

function loadOpenApiSpec(forceReload = false) {
  if (!cachedSpec || forceReload || process.env.NODE_ENV !== "production") {
    const yamlContent = fs.readFileSync(OPENAPI_YAML_PATH, "utf8");
    cachedSpec = parseSimpleYaml(yamlContent);
  }
  return cachedSpec;
}

const EXPLORER_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Librarium API v1 — OpenAPI 3.1 Explorer</title>
  <link rel="stylesheet" href="/api/v1/docs/explorer.css" />
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div>
        <h1 id="api-title">Librarium API</h1>
        <p id="api-subtitle" class="muted">Loading OpenAPI 3.1 specification...</p>
      </div>
      <div class="topbar-actions">
        <a class="btn-link" href="/api/v1/openapi.json" target="_blank" rel="noopener">openapi.json</a>
        <a class="btn-link" href="/api/v1/openapi.yaml" target="_blank" rel="noopener">openapi.yaml</a>
      </div>
    </div>
    <div class="toolbar">
      <input id="search-input" type="search" placeholder="Filter endpoints by path, method, or summary..." />
      <input id="bearer-input" type="password" placeholder="Bearer JWT token (optional for Try It Out)" />
      <button id="clear-token-btn" type="button">Clear Token</button>
    </div>
  </header>
  <main class="container">
    <aside id="tag-nav" class="sidebar"></aside>
    <section id="endpoints" class="endpoints"></section>
  </main>
  <script src="/api/v1/docs/explorer.js"></script>
</body>
</html>
`;

const EXPLORER_CSS = `:root {
  --bg: #0f1419;
  --surface: #161d24;
  --elevated: #1e2731;
  --border: #2a3542;
  --text: #e8eef4;
  --muted: #93a1b0;
  --accent: #38bdf8;
  --get: #10b981;
  --post: #3b82f6;
  --patch: #f59e0b;
  --put: #f59e0b;
  --delete: #ef4444;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}
.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 14px 24px;
}
.topbar-inner {
  max-width: 1280px;
  margin: 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}
h1 { margin: 0; font-size: 18px; letter-spacing: -0.01em; }
.muted { margin: 2px 0 0; color: var(--muted); font-size: 13px; }
.topbar-actions { display: flex; gap: 8px; }
.btn-link, button {
  background: var(--elevated);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 6px 12px;
  font-size: 12px;
  text-decoration: none;
  cursor: pointer;
}
.btn-link:hover, button:hover { border-color: var(--accent); }
.toolbar {
  max-width: 1280px;
  margin: 12px auto 0;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.toolbar input {
  flex: 1;
  min-width: 220px;
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 8px 10px;
  font-size: 13px;
}
.container {
  max-width: 1280px;
  margin: 20px auto;
  padding: 0 24px 48px;
  display: grid;
  grid-template-columns: 220px 1fr;
  gap: 20px;
}
@media (max-width: 820px) {
  .container { grid-template-columns: 1fr; }
  .sidebar { display: none; }
}
.sidebar {
  position: sticky;
  top: 124px;
  align-self: start;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 12px;
}
.sidebar a {
  display: flex;
  justify-content: space-between;
  color: var(--muted);
  text-decoration: none;
  font-size: 13px;
  padding: 6px 8px;
  border-radius: 4px;
}
.sidebar a:hover { background: var(--elevated); color: var(--text); }
.tag-section { margin-bottom: 24px; }
.tag-header {
  font-size: 14px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  margin: 0 0 10px;
  border-bottom: 1px solid var(--border);
  padding-bottom: 6px;
}
.op-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  margin-bottom: 8px;
  overflow: hidden;
}
.op-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  cursor: pointer;
}
.op-summary:hover { background: var(--elevated); }
.method {
  font-family: var(--mono);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  padding: 3px 8px;
  border-radius: 3px;
  min-width: 62px;
  text-align: center;
  color: #fff;
}
.method-get { background: var(--get); }
.method-post { background: var(--post); }
.method-patch { background: var(--patch); }
.method-put { background: var(--put); }
.method-delete { background: var(--delete); }
.op-path { font-family: var(--mono); font-size: 13px; font-weight: 600; }
.op-desc { color: var(--muted); font-size: 13px; margin-left: auto; text-align: right; }
.op-body {
  display: none;
  border-top: 1px solid var(--border);
  padding: 14px;
  background: var(--bg);
}
.op-card.open .op-body { display: block; }
.try-grid { display: grid; gap: 10px; }
label { font-size: 12px; color: var(--muted); display: block; margin-bottom: 4px; }
textarea, .param-input {
  width: 100%;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 8px;
  font-family: var(--mono);
  font-size: 12px;
}
textarea { min-height: 92px; }
pre {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 10px;
  overflow-x: auto;
  font-family: var(--mono);
  font-size: 12px;
  margin: 8px 0 0;
}
.badge {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--muted);
  border: 1px solid var(--border);
  padding: 2px 6px;
  border-radius: 3px;
}
`;

const EXPLORER_JS = `(function () {
  const titleEl = document.getElementById("api-title");
  const subtitleEl = document.getElementById("api-subtitle");
  const navEl = document.getElementById("tag-nav");
  const listEl = document.getElementById("endpoints");
  const searchEl = document.getElementById("search-input");
  const bearerEl = document.getElementById("bearer-input");
  const clearBtn = document.getElementById("clear-token-btn");

  clearBtn.addEventListener("click", function () {
    bearerEl.value = "";
  });

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderSpec(spec) {
    titleEl.textContent = (spec.info && spec.info.title ? spec.info.title : "API") +
      " v" + (spec.info && spec.info.version ? spec.info.version : "1.0.0") +
      " (OpenAPI " + (spec.openapi || "3.1.0") + ")";
    subtitleEl.textContent = (spec.info && spec.info.description) || "";

    const basePath = (spec.servers && spec.servers[0] && spec.servers[0].url) || "/api/v1";
    const groups = new Map();

    const paths = spec.paths || {};
    Object.keys(paths).forEach(function (pathKey) {
      const methods = paths[pathKey] || {};
      Object.keys(methods).forEach(function (method) {
        const op = methods[method];
        const tag = (op.tags && op.tags[0]) || "General";
        if (!groups.has(tag)) groups.set(tag, []);
        groups.get(tag).push({ method: method, path: pathKey, op: op });
      });
    });

    function draw(filterText) {
      const q = (filterText || "").trim().toLowerCase();
      navEl.innerHTML = "";
      listEl.innerHTML = "";

      groups.forEach(function (items, tag) {
        const filtered = items.filter(function (item) {
          if (!q) return true;
          return (
            item.path.toLowerCase().includes(q) ||
            item.method.toLowerCase().includes(q) ||
            String(item.op.summary || "").toLowerCase().includes(q) ||
            tag.toLowerCase().includes(q)
          );
        });
        if (filtered.length === 0) return;

        const navLink = document.createElement("a");
        navLink.href = "#tag-" + tag.toLowerCase();
        navLink.innerHTML = "<span>" + escapeHtml(tag) + "</span><span class=\\"badge\\">" + filtered.length + "</span>";
        navEl.appendChild(navLink);

        const sec = document.createElement("div");
        sec.className = "tag-section";
        sec.id = "tag-" + tag.toLowerCase();
        sec.innerHTML = "<h2 class=\\"tag-header\\">" + escapeHtml(tag) + "</h2>";

        filtered.forEach(function (item) {
          const card = document.createElement("div");
          card.className = "op-card";
          const isPublic = Array.isArray(item.op.security) && item.op.security.length === 0;

          card.innerHTML =
            "<div class=\\"op-summary\\">" +
              "<span class=\\"method method-" + escapeHtml(item.method) + "\\">" + escapeHtml(item.method) + "</span>" +
              "<span class=\\"op-path\\">" + escapeHtml(basePath + item.path) + "</span>" +
              "<span class=\\"badge\\">" + (isPublic ? "Public" : "Bearer") + "</span>" +
              "<span class=\\"op-desc\\">" + escapeHtml(item.op.summary || "") + "</span>" +
            "</div>" +
            "<div class=\\"op-body\\">" +
              "<div class=\\"try-grid\\">" +
                "<div><label>Target URL</label><input class=\\"param-input url-field\\" value=\\"" + escapeHtml(basePath + item.path) + "\\" /></div>" +
                (item.method === "post" || item.method === "patch" || item.method === "put"
                  ? "<div><label>JSON Body</label><textarea class=\\"body-field\\">{}</textarea></div>"
                  : "") +
                "<div><button type=\\"button\\" class=\\"send-btn\\">Send Request</button></div>" +
                "<pre class=\\"resp-box\\">Click Send Request to invoke endpoint.</pre>" +
              "</div>" +
            "</div>";

          const summary = card.querySelector(".op-summary");
          summary.addEventListener("click", function () {
            card.classList.toggle("open");
          });

          const sendBtn = card.querySelector(".send-btn");
          const urlField = card.querySelector(".url-field");
          const bodyField = card.querySelector(".body-field");
          const respBox = card.querySelector(".resp-box");

          sendBtn.addEventListener("click", async function () {
            const headers = {};
            const token = bearerEl.value.trim();
            if (token) headers["Authorization"] = "Bearer " + token;
            const opts = { method: item.method.toUpperCase(), headers: headers, credentials: "include" };
            if (bodyField) {
              headers["Content-Type"] = "application/json";
              opts.body = bodyField.value;
            }
            respBox.textContent = "Sending...";
            try {
              const res = await fetch(urlField.value, opts);
              const text = await res.text();
              let formatted = text;
              try { formatted = JSON.stringify(JSON.parse(text), null, 2); } catch (_) {}
              respBox.textContent = "HTTP " + res.status + "\\n\\n" + formatted;
            } catch (err) {
              respBox.textContent = "Request failed: " + err.message;
            }
          });

          sec.appendChild(card);
        });

        listEl.appendChild(sec);
      });
    }

    searchEl.addEventListener("input", function () {
      draw(searchEl.value);
    });
    draw("");
  }

  fetch("/api/v1/openapi.json")
    .then(function (r) { return r.json(); })
    .then(renderSpec)
    .catch(function (err) {
      subtitleEl.textContent = "Failed to load OpenAPI spec: " + err.message;
    });
})();
`;

const router = express.Router();

router.get("/openapi.json", (req, res, next) => {
  try {
    const spec = loadOpenApiSpec();
    return res.json(spec);
  } catch (err) {
    return next(err);
  }
});

router.get("/openapi.yaml", (req, res, next) => {
  try {
    const yamlContent = fs.readFileSync(OPENAPI_YAML_PATH, "utf8");
    res.setHeader("Content-Type", "text/yaml; charset=utf-8");
    return res.send(yamlContent);
  } catch (err) {
    return next(err);
  }
});

router.get("/docs", (req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.send(EXPLORER_HTML);
});

router.get("/docs/explorer.css", (req, res) => {
  res.setHeader("Content-Type", "text/css; charset=utf-8");
  return res.send(EXPLORER_CSS);
});

router.get("/docs/explorer.js", (req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  return res.send(EXPLORER_JS);
});

router.parseSimpleYaml = parseSimpleYaml;
router.loadOpenApiSpec = loadOpenApiSpec;

module.exports = router;
