// Reads metrics back from PostHog with its query API (HogQL).
// Needs a personal API key with the Query: Read permission, kept server-side in .env.local:
//   POSTHOG_PERSONAL_API_KEY=phx_...
//   POSTHOG_PROJECT_ID=790417
//   POSTHOG_API_HOST=https://eu.posthog.com   (optional, only for EU Cloud projects)

const DEFAULT_API_HOST = 'https://us.posthog.com';
const CACHE_MS = 20_000; // PostHog rate-limits queries per project, so share results briefly
const MIN_FRESH_MS = 5_000; // even a manual refresh reuses a result younger than this

const cache = new Map(); // key -> { at, data }
const inFlight = new Map(); // key -> promise, so simultaneous requests share one PostHog query

const REQUIRED = ['POSTHOG_PERSONAL_API_KEY', 'POSTHOG_PROJECT_ID'];

// Names of the required settings that aren't set (empty list when ready).
export function posthogMissing() {
  return REQUIRED.filter((name) => !process.env[name]);
}

export function posthogConfigured() {
  return posthogMissing().length === 0;
}

async function hogql(query) {
  const host = (process.env.POSTHOG_API_HOST || DEFAULT_API_HOST).replace(/\/$/, '');
  const project = encodeURIComponent(process.env.POSTHOG_PROJECT_ID);
  const res = await fetch(`${host}/api/projects/${project}/query/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.POSTHOG_PERSONAL_API_KEY}`,
    },
    body: JSON.stringify({
      query: { kind: 'HogQLQuery', query },
      // PostHog caches query results by query text, and ours never changes, so without this it
      // keeps returning an old answer (and an old "last 30 minutes"). Our own CACHE_MS covers rate limits.
      refresh: 'force_blocking',
      name: 'awesomebank_admin_metrics',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.detail || data.error || `HTTP ${res.status}`;
    throw new Error(`PostHog query failed: ${detail}`);
  }
  return data.results || [];
}

const minuteKey = (ms) => new Date(Math.floor(ms / 60_000) * 60_000).toISOString().slice(0, 16); // YYYY-MM-DDTHH:MM

// Shared cache + in-flight dedupe for every admin query.
// fresh: skip the cache (manual refresh), unless the cached result is only seconds old.
function cached(cacheKey, fresh, compute) {
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < (fresh ? MIN_FRESH_MS : CACHE_MS)) return Promise.resolve(hit.data);
  if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);
  const promise = compute()
    .then((data) => {
      cache.set(cacheKey, { at: Date.now(), data });
      return data;
    })
    .finally(() => inFlight.delete(cacheKey));
  inFlight.set(cacheKey, promise);
  return promise;
}

// The last `minutes` whole minutes, oldest first, as YYYY-MM-DDTHH:MM keys.
function lastMinutes(minutes) {
  const now = Date.now();
  const keys = [];
  for (let i = minutes - 1; i >= 0; i--) keys.push(minuteKey(now - i * 60_000));
  return keys;
}

// Per-minute counts of `event` for one user over the last `minutes` minutes.
// Returns every minute (zeros included) so the chart always has a full window.
export function eventCountsByMinute(event, userId, minutes = 15, { fresh = false } = {}) {
  if (!/^[a-z0-9_$]+$/i.test(event)) throw new Error('Bad event name');
  const id = Number(userId);
  if (!Number.isInteger(id) || id < 1) throw new Error('Bad user id');

  return cached(`${event}:${id}:${minutes}`, fresh, async () => {
    const rows = await hogql(`
      SELECT formatDateTime(toStartOfMinute(timestamp), '%Y-%m-%dT%H:%i') AS minute, count() AS n
      FROM events
      WHERE event = '${event}'
        AND toInt(properties.user_id) = ${id}
        AND timestamp > now() - INTERVAL ${minutes} MINUTE
      GROUP BY minute
      ORDER BY minute`);

    const counts = new Map(rows.map(([minute, n]) => [minute, Number(n)]));
    const points = lastMinutes(minutes).map((key) => ({ minute: `${key}:00Z`, count: counts.get(key) || 0 }));
    return { event, userId: id, points, total: points.reduce((sum, p) => sum + p.count, 0) };
  });
}

// Transfer API latency (transfer_response.duration_ms) for one sending user over the last
// `minutes` minutes: every transfer as its own point (for a scatter plot), plus a summary.
export function transferLatency(userId, minutes = 15, { fresh = false } = {}) {
  const id = Number(userId);
  if (!Number.isInteger(id) || id < 1) throw new Error('Bad user id');

  return cached(`latency:${id}:${minutes}`, fresh, async () => {
    const transfers = await transferRows(`AND toInt(properties.user_id) = ${id}`, minutes);
    const now = Date.now();
    return {
      event: 'transfer_response',
      userId: id,
      from: now - minutes * 60_000,
      to: now,
      transfers,
      summary: summarize(transfers),
    };
  });
}

// A/B comparison (Exercise #3): every user's transfers in the window that recorded an
// api_version (v1 or v2, picked at random per transfer), with a summary per version.
export function abComparison(minutes = 15, { fresh = false } = {}) {
  return cached(`ab:${minutes}`, fresh, async () => {
    const transfers = await transferRows(`AND toString(properties.api_version) IN ('v1', 'v2')`, minutes);
    const now = Date.now();
    const versions = {};
    for (const version of ['v1', 'v2']) {
      const mine = transfers.filter((t) => t.version === version);
      versions[version] = { ...summarize(mine), users: [...new Set(mine.map((t) => t.userId))].sort((a, b) => a - b) };
    }
    return { event: 'transfer_response', from: now - minutes * 60_000, to: now, transfers, versions };
  });
}

// transfer_response events in the window (plus an extra WHERE condition), oldest first.
async function transferRows(extraWhere, minutes) {
  const rows = await hogql(`
    SELECT toUnixTimestamp64Milli(timestamp) AS ts,
      toFloat(properties.duration_ms) AS ms,
      toString(properties.success) = 'true' AS ok,
      toInt(properties.user_id) AS user_id,
      toInt(properties.to_user_id) AS to_user_id,
      toString(properties.api_version) AS api_version
    FROM events
    WHERE event = 'transfer_response'
      ${extraWhere}
      AND timestamp > now() - INTERVAL ${minutes} MINUTE
    ORDER BY timestamp
    LIMIT 5000`);
  return rows
    .filter(([, ms]) => ms !== null)
    .map(([ts, ms, ok, userId, toUserId, version]) => ({
      ts: Number(ts),
      ms: Math.round(Number(ms)),
      ok: Boolean(Number(ok)),
      userId,
      toUserId,
      version: version || null,
    }));
}

// Count, average, p50, p95, max and failures for a list of transfers.
function summarize(transfers) {
  const sorted = transfers.map((t) => t.ms).sort((a, b) => a - b);
  const pct = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)] : null);
  return {
    count: transfers.length,
    avg: sorted.length ? Math.round(sorted.reduce((sum, v) => sum + v, 0) / sorted.length) : null,
    p50: pct(0.5),
    p95: pct(0.95),
    max: sorted.length ? sorted[sorted.length - 1] : null,
    failed: transfers.filter((t) => !t.ok).length,
  };
}
