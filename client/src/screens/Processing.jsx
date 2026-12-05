import { useEffect, useRef, useState } from 'react';
import * as apiV1 from '../api.js';
import * as apiV2 from '../api.v2.js'; // A/B test (Exercise #3)
import { track, getFeatureFlagFor } from '../analytics.js';

const { getUserId } = apiV1;

const MIN_ANIMATION_MS = 2000; // let the money fly for a moment
const BILLS = 7;

// A/B test (Exercise #3): the PostHog flag `transfer-api-version` puts each user in `control`
// (api.js) or `test` (api.v2.js). Anything else, including a flag that can't load, uses v1.
async function chooseApi(userId) {
  // TODO: use getFeatureFlagFor() method passing in userId and using feature flag called
  // 'transfer-api-version' to specify apiV1 or apiV2
  return apiV1
}

// Calls the transfer API and reports how long it took to PostHog (transfer_response),
// whether it succeeded or failed. Only the API call is timed, not the animation.
// `from` (optional, { id }): who sends the money. Defaults to the user selected on the ATM;
// the admin page's load generator passes other users. The request and the event are both made
// as `from`, so nothing else has to switch users.
export async function timedTransfer(amount, payee, from) {
  const userId = from?.id ?? getUserId();
  const { api, API_VERSION } = await chooseApi(userId); // before the timer starts
  const start = performance.now();
  const report = (success, error) => {
    // TODO: send a 'transfer_response' event with track() to measure speed.
    // Properties: user_id, to_user_id, amount, duration_ms, success, api_version (+ error when it failed).
    // duration_ms = how long since `start`. Pass { userId } as track's third argument so the
    // event is sent as the sender (the admin page's SEND LOAD AS ALL USERS needs this).
  };
  try {
    const result = await api.transfer(amount, payee.id, userId);
    report(true);
    return result;
  } catch (err) {
    report(false, err.message);
    throw err;
  }
}

export default function Processing({ amount, payee, onDone, onClose }) {
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // React StrictMode runs effects twice in dev
    started.current = true;
    const minWait = new Promise((r) => setTimeout(r, MIN_ANIMATION_MS));
    Promise.all([timedTransfer(amount, payee), minWait])
      .then(([result]) => onDone(result))
      .catch((err) => setError(err.message.toUpperCase()));
  }, []);

  if (error) {
    return (
      <div className="stack">
        <p className="error">TRANSFER FAILED: {error}</p>
        <div className="menu">
          <button className="btn" onClick={onClose}>
            CLOSE
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <p className="prompt blink">PROCESSING...</p>
      <div className="flight" aria-label="Money flying to the payee">
        <div className="vault">YOU</div>
        <div className="lane">
          {Array.from({ length: BILLS }, (_, i) => (
            <span key={i} className="bill" style={{ animationDelay: `${i * 0.35}s` }}>
              $
            </span>
          ))}
        </div>
        <div className="vault">{payee.name.toUpperCase()}</div>
      </div>
    </div>
  );
}
