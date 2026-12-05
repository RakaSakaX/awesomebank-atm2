import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, listUsers, getAccountsView, transfer } from './store.js';
import { posthogConfigured, posthogMissing, eventCountsByMinute, transferLatency, abComparison } from './posthog.js';

// Load server settings (e.g. the PostHog personal API key) from .env.local if it exists.
// Restart the server after editing .env.local.
try {
  process.loadEnvFile(path.join(ROOT_DIR, '.env.local'));
} catch {
  // no .env.local: PostHog-backed admin metrics stay off
}

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT || 3001);

// The browser sends the selected user's id (1..n) as x-user-id.
const userIdOf = (req) => Number(req.get('x-user-id')) || null;

// Valid: "100", " 42.50 ". Invalid: "$100", "ten", "1,000", "", "-20", "0".
function parseAmount(input) {
  const text = String(input ?? '').trim();
  if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(text)) return null;
  const value = Number(text);
  return value > 0 ? value : null;
}

app.use((req, _res, next) => {
  if (req.path.startsWith('/api')) console.log(`[http] ${req.method} ${req.path} user=${req.get('x-user-id') ?? '-'}`);
  next();
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Everyone who can be picked on the Select User screen.
app.get('/api/users', (_req, res) => res.json(listUsers()));

// The selected user's account, plus everyone they can send money to.
app.get('/api/accounts', (req, res) => {
  const view = getAccountsView(userIdOf(req));
  if (!view.me) return res.status(404).json({ error: 'Unknown user' });
  res.json(view);
});

// Step 1 of the transfer flow: is what the customer typed a valid amount?
app.post('/api/transfer/validate', (req, res) => {
  const amount = parseAmount(req.body?.amount);
  if (amount === null) return res.status(400).json({ error: 'Please enter a valid amount' });
  res.json({ amount });
});

// Artificial latency for the transfer API, so response-time monitoring has something to show.
// Every transfer waits a random 200-1500 ms before it runs.
const TRANSFER_JITTER_MS = { min: 200, max: 1500 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = ({ min, max }) => min + Math.random() * (max - min);

// Final step: move the money.
app.post('/api/transfer', async (req, res) => {
  await sleep(jitter(TRANSFER_JITTER_MS));
  const amount = parseAmount(req.body?.amount);
  if (amount === null) return res.status(400).json({ error: 'Please enter a valid amount' });
  try {
    res.json(transfer(userIdOf(req), Number(req.body?.to), amount));
  } catch (err) {
    console.log(`[transfer] failed: ${err.message}`);
    res.status(400).json({ error: err.message });
  }
});

// ---- Admin ----
const WINDOW_MINUTES = 15;
// Clicks on Check Balance per minute, last 15 minutes, for the selected user (x-user-id).
// ?fresh=1 (the Refresh button) skips the server's short cache.
app.get('/api/admin/metrics', async (req, res) => {
  if (!posthogConfigured()) {
    return res.json({ configured: false, missing: posthogMissing() });
  }
  const userId = userIdOf(req);
  if (!userId) return res.status(400).json({ error: 'Select a user first' });
  try {
    res.json({ configured: true, ...(await eventCountsByMinute('check_balance_clicked', userId, WINDOW_MINUTES, { fresh: req.query.fresh === '1' })) });
  } catch (err) {
    console.log(`[admin] ${err.message}`);
    res.status(502).json({ error: err.message });
  }
});

// Transfer API latency (transfer_response.duration_ms) for transfers sent by the selected user
// (x-user-id), last 15 minutes.
app.get('/api/admin/latency', async (req, res) => {
  if (!posthogConfigured()) return res.json({ configured: false, missing: posthogMissing() });
  const userId = userIdOf(req);
  if (!userId) return res.status(400).json({ error: 'Select a user first' });
  try {
    res.json({
      configured: true,
      ...(await transferLatency(userId, WINDOW_MINUTES, { fresh: req.query.fresh === '1' })),
    });
  } catch (err) {
    console.log(`[admin] ${err.message}`);
    res.status(502).json({ error: err.message });
  }
});

// A/B test (Exercise #3): transfer latency by api_version (v1 vs v2), all users, last 15 minutes.
app.get('/api/admin/ab', async (req, res) => {
  if (!posthogConfigured()) return res.json({ configured: false, missing: posthogMissing() });
  try {
    res.json({ configured: true, ...(await abComparison(WINDOW_MINUTES, { fresh: req.query.fresh === '1' })) });
  } catch (err) {
    console.log(`[admin] ${err.message}`);
    res.status(502).json({ error: err.message });
  }
});

// Serve the built React app (npm run build) when it exists.
const dist = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => console.log(`AwesomeBank ATM server on http://localhost:${PORT}`));
