// PostHog product analytics.
// By default, dev and prod both report to the "awesomebank-atm" project.
// To send to your own PostHog project instead, copy .env.example to .env.local and set your key
// (see README). Project keys are public, write-only keys: they can send events but not read them.
import posthog from 'posthog-js';

const DEFAULT_KEY = 'phc_sjwRVXiPEG8vEirabrfsYpGu3kw4WuZ7Q98FCcTcSWZZ';
const DEFAULT_HOST = 'https://us.i.posthog.com';

const projectKey = import.meta.env.VITE_POSTHOG_KEY || DEFAULT_KEY;
const host = import.meta.env.VITE_POSTHOG_HOST || DEFAULT_HOST;

posthog.init(projectKey, {
  api_host: host,
  // Only send events we capture ourselves with track().
  autocapture: false, // no automatic click/input events ($autocapture)
  capture_pageview: false, // no automatic $pageview
  capture_pageleave: false, // no automatic $pageleave
});

// Attribute events to the selected ATM user (user_id 1..n).
// When a different person takes over this browser, reset() first so their
// events don't merge into the previous user's profile.
export function identifyUser(user, previousUserId) {
  if (previousUserId && previousUserId !== user.id) posthog.reset();
  posthog.identify(String(user.id), user.name ? { name: user.name } : undefined);
}

// The selected user, as PostHog knows them.
const isCurrentUser = (userId) => !userId || String(userId) === posthog.get_distinct_id();

// Send an event. Pass { userId } to send it as another user (e.g. from the load generator):
// the selected user's events go through posthog-js; anyone else's go straight to PostHog's
// capture API, with the same event name and properties.
export function track(event, props, { userId } = {}) {
  if (isCurrentUser(userId)) {
    posthog.capture(event, props);
    return;
  }
  sendAs(userId, event, props);
}

function sendAs(userId, event, properties) {
  fetch(`${host.replace(/\/$/, '')}/i/v0/e/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: projectKey,
      event,
      distinct_id: String(userId),
      properties,
      timestamp: new Date().toISOString(),
    }),
  }).catch(() => {}); // analytics must never break a transfer
}

// Value of feature flag `key` for a user (default: the selected user), e.g. a variant like
// 'control' or 'test'; undefined if it can't be loaded. Like posthog.getFeatureFlag(), it
// records that the user saw the flag ($feature_flag_called), which PostHog experiments need.
// For users other than the selected one, it asks PostHog's flags API once and remembers it.
const flagCache = new Map(); // `${userId}:${key}` -> Promise<value>
const exposed = new Set(); // `${userId}:${key}:${value}` already reported

export async function getFeatureFlagFor(userId, key) {
  if (isCurrentUser(userId)) {
    const value = posthog.getFeatureFlag(key);
    if (value !== undefined) return value;
    await new Promise((resolve) => {
      const unsubscribe = posthog.onFeatureFlags(() => {
        unsubscribe?.();
        resolve();
      });
      setTimeout(resolve, 3000);
    });
    return posthog.getFeatureFlag(key);
  }

  const cacheKey = `${userId}:${key}`;
  if (!flagCache.has(cacheKey)) flagCache.set(cacheKey, fetchFlag(userId, key));
  const value = await flagCache.get(cacheKey);
  if (value === undefined) flagCache.delete(cacheKey); // try again next time

  const exposure = `${cacheKey}:${value}`;
  if (value !== undefined && !exposed.has(exposure)) {
    exposed.add(exposure);
    sendAs(userId, '$feature_flag_called', { $feature_flag: key, $feature_flag_response: value });
  }
  return value;
}

async function fetchFlag(userId, flagKey) {
  try {
    const res = await fetch(`${host.replace(/\/$/, '')}/flags/?v=2`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: projectKey, distinct_id: String(userId) }),
    });
    const data = await res.json();
    const flag = data.flags?.[flagKey];
    if (flag) return flag.variant ?? flag.enabled;
    return data.featureFlags?.[flagKey];
  } catch {
    return undefined;
  }
}
