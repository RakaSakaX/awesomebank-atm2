// Tiny API client. Every request carries the selected user's id.
// api.v2.js is a drop-in replacement with the same exports (Exercise #3).
const USER_KEY = 'atm-user-id';

export const API_VERSION = 'v1';

export function getUserId() {
  return Number(localStorage.getItem(USER_KEY)) || null;
}

export function setUserId(id) {
  localStorage.setItem(USER_KEY, String(id));
}

// userId: who the request is made as (the x-user-id header). Defaults to the selected user.
async function request(method, url, body, userId = getUserId()) {
  const headers = { 'Content-Type': 'application/json' };
  if (userId) headers['x-user-id'] = String(userId);
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  users: () => request('GET', '/api/users'),
  accounts: () => request('GET', '/api/accounts'),
  validateAmount: (amount) => request('POST', '/api/transfer/validate', { amount }),
  // fromUserId (optional): send as this user instead of the selected one (used by the load generator).
  transfer: (amount, to, fromUserId = getUserId()) => request('POST', '/api/transfer', { amount, to }, fromUserId),
  adminMetrics: (fresh = false) => request('GET', `/api/admin/metrics${fresh ? '?fresh=1' : ''}`),
  adminLatency: (fresh = false) => request('GET', `/api/admin/latency${fresh ? '?fresh=1' : ''}`),
  adminAb: (fresh = false) => request('GET', `/api/admin/ab${fresh ? '?fresh=1' : ''}`),
};

export const money = (n) =>
  (n < 0 ? '-$' : '$') +
  Math.abs(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
