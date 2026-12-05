// API client v2: a drop-in replacement for api.js, used for the A/B test in Exercise #3.
//
// It has exactly the same exports as api.js. The only difference: api.transfer() waits an
// artificial 1-2 seconds in the browser before sending the request, to simulate a slower
// implementation. Everything else is the same code as v1.
import { api as v1, getUserId, setUserId, money } from './api.js';

export { getUserId, setUserId, money };

export const API_VERSION = 'v2';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const CLIENT_DELAY_MS = { min: 1000, max: 2000 };

export const api = {
  ...v1,
  // Same signature as v1. fromUserId is read before the delay, so it can't change underneath.
  transfer: async (amount, to, fromUserId = getUserId()) => {
    await sleep(CLIENT_DELAY_MS.min + Math.random() * (CLIENT_DELAY_MS.max - CLIENT_DELAY_MS.min));
    return v1.transfer(amount, to, fromUserId);
  },
};
