/**
 * In-memory HTTP observability metrics middleware and Prometheus 0.0.4 formatter.
 */

const MAX_LATENCY_SAMPLES = 1000;

const state = {
  totalRequests: 0,
  errorRequests: 0,
  totalDurationMs: 0,
  durationBuckets: {
    le50: 0,
    le150: 0,
    le500: 0,
    gt500: 0,
  },
  // Key: `${method}|${routeGroup}|${statusClass}`
  counters: new Map(),
  recentDurations: [],
};

function resolveRouteGroup(req) {
  if (req.route && req.route.path) {
    const routePath = req.route.path === "/" ? "" : req.route.path;
    return `${req.baseUrl || ""}${routePath}` || "/";
  }

  const cleanPath = String(req.originalUrl || req.url || "/").split("?")[0];
  const parts = cleanPath.split("/").filter(Boolean);
  if (parts.length === 0) return "/";
  if (parts[0] === "api" && parts[1] === "v1" && parts[2]) {
    return `/api/v1/${parts[2]}`;
  }
  if (parts[0] === "api" && parts[1]) {
    return `/api/${parts[1]}`;
  }
  return `/${parts[0]}`;
}

function escapeLabelValue(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n");
}

function recordRequestMetric({ method, routeGroup, statusCode, durationMs }) {
  const safeDuration = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
  const code = Number(statusCode) || 200;
  const statusClass = `${Math.floor(code / 100)}xx`;
  const normalizedMethod = String(method || "GET").toUpperCase();

  state.totalRequests += 1;
  if (code >= 400) {
    state.errorRequests += 1;
  }
  state.totalDurationMs += safeDuration;

  if (safeDuration <= 50) {
    state.durationBuckets.le50 += 1;
  } else if (safeDuration <= 150) {
    state.durationBuckets.le150 += 1;
  } else if (safeDuration <= 500) {
    state.durationBuckets.le500 += 1;
  } else {
    state.durationBuckets.gt500 += 1;
  }

  const key = `${normalizedMethod}|${routeGroup}|${statusClass}`;
  state.counters.set(key, (state.counters.get(key) || 0) + 1);

  state.recentDurations.push(safeDuration);
  if (state.recentDurations.length > MAX_LATENCY_SAMPLES) {
    state.recentDurations.shift();
  }
}

/**
 * Express middleware recording request count, status class, and latency buckets.
 */
function metricsMiddleware(req, res, next) {
  const startNs = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const routeGroup = resolveRouteGroup(req);
    recordRequestMetric({
      method: req.method,
      routeGroup,
      statusCode: res.statusCode,
      durationMs,
    });
  });

  next();
}

/**
 * Computes approximate p95 latency from the rolling sample window.
 */
function computeP95ApproxMs() {
  if (state.recentDurations.length === 0) return 0;
  const sorted = [...state.recentDurations].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(sorted.length * 0.95) - 1)
  );
  return Number(sorted[idx].toFixed(2));
}

/**
 * Returns a JSON-serializable snapshot of live HTTP metrics.
 */
function getMetricsSnapshot() {
  const avgDurationMs =
    state.totalRequests > 0
      ? Number((state.totalDurationMs / state.totalRequests).toFixed(2))
      : 0;

  const routes = [];
  for (const [key, count] of state.counters.entries()) {
    const [method, route_group, status_class] = key.split("|");
    routes.push({ method, route_group, status_class, count });
  }
  routes.sort((a, b) => b.count - a.count);

  return {
    totalRequests: state.totalRequests,
    errorRequests: state.errorRequests,
    avgDurationMs,
    p95ApproxMs: computeP95ApproxMs(),
    durationBuckets: {
      "<=50ms": state.durationBuckets.le50,
      "<=150ms": state.durationBuckets.le150,
      "<=500ms": state.durationBuckets.le500,
      ">500ms": state.durationBuckets.gt500,
    },
    routes,
    uptimeSeconds: Math.floor(process.uptime()),
  };
}

/**
 * Formats collected metrics in Prometheus text exposition format (0.0.4).
 */
function formatPrometheusMetrics() {
  const lines = [];

  lines.push("# HELP librarium_http_requests_total Total HTTP requests processed");
  lines.push("# TYPE librarium_http_requests_total counter");
  for (const [key, count] of state.counters.entries()) {
    const [method, routeGroup, statusClass] = key.split("|");
    lines.push(
      `librarium_http_requests_total{method="${escapeLabelValue(method)}",route_group="${escapeLabelValue(routeGroup)}",status_class="${escapeLabelValue(statusClass)}"} ${count}`
    );
  }

  lines.push("# HELP librarium_http_errors_total Total HTTP error responses (4xx and 5xx)");
  lines.push("# TYPE librarium_http_errors_total counter");
  lines.push(`librarium_http_errors_total ${state.errorRequests}`);

  const le50 = state.durationBuckets.le50;
  const le150 = le50 + state.durationBuckets.le150;
  const le500 = le150 + state.durationBuckets.le500;
  const total = state.totalRequests;

  lines.push("# HELP librarium_http_request_duration_ms HTTP request duration in milliseconds");
  lines.push("# TYPE librarium_http_request_duration_ms histogram");
  lines.push(`librarium_http_request_duration_ms_bucket{le="50"} ${le50}`);
  lines.push(`librarium_http_request_duration_ms_bucket{le="150"} ${le150}`);
  lines.push(`librarium_http_request_duration_ms_bucket{le="500"} ${le500}`);
  lines.push(`librarium_http_request_duration_ms_bucket{le="+Inf"} ${total}`);
  lines.push(
    `librarium_http_request_duration_ms_sum ${Number(state.totalDurationMs.toFixed(3))}`
  );
  lines.push(`librarium_http_request_duration_ms_count ${total}`);

  lines.push("# HELP librarium_process_uptime_seconds Process uptime in seconds");
  lines.push("# TYPE librarium_process_uptime_seconds gauge");
  lines.push(`librarium_process_uptime_seconds ${Number(process.uptime().toFixed(2))}`);

  const mem = process.memoryUsage();
  lines.push("# HELP librarium_process_resident_memory_bytes Resident memory size in bytes");
  lines.push("# TYPE librarium_process_resident_memory_bytes gauge");
  lines.push(`librarium_process_resident_memory_bytes ${mem.rss}`);

  return `${lines.join("\n")}\n`;
}

function resetMetrics() {
  state.totalRequests = 0;
  state.errorRequests = 0;
  state.totalDurationMs = 0;
  state.durationBuckets.le50 = 0;
  state.durationBuckets.le150 = 0;
  state.durationBuckets.le500 = 0;
  state.durationBuckets.gt500 = 0;
  state.counters.clear();
  state.recentDurations.length = 0;
}

module.exports = {
  metricsMiddleware,
  formatPrometheusMetrics,
  getMetricsSnapshot,
  resetMetrics,
};
