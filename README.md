# AwesomeBank ATM 2 🏧

AwesomeBank ATM project built to teach Continuous Quality topics

## Quick start

```bash
npm install
npm run dev
```
Open http://localhost:5173. The API runs on :3001 and restarts on changes.

Reset everyone to $1,000:
```bash
`npm run reset`
```

A/B test: the PostHog flag `transfer-api-version` sends each user's transfers through `api.js`
(`control`) or `api.v2.js` (`test`), recorded as `api_version` on `transfer_response`. The admin
page's **A/B test** panel compares the two; **SEND LOAD AS ALL USERS** puts traffic on both.

Induce load: on the admin page, **SEND LOAD AS \<USER\> (60 SEC)** sends about 40 transfers over a minute
from the selected user to random users, and **SEND LOAD AS ALL USERS** from random users. Both go
through `timedTransfer(amount, payee, from)` in `Processing.jsx`, which makes the request, reads the
flag and sends the event as `from`.

### Using your own PostHog project (optional)

This optional step will allow you to send metrics to your own PostHog project:
1. In PostHog, open **Project settings** and copy your **Project API key** (starts with `phc_`).
   Note whether your project is on US Cloud or EU Cloud.
2. Copy the example file:
   ```bash
   cp .env.example .env.local
   ```
3. In `.env.local`, uncomment `VITE_POSTHOG_KEY` and paste your key. If your project is on
   EU Cloud, also uncomment `VITE_POSTHOG_HOST` and set it to `https://eu.i.posthog.com`.
4. Restart `npm run dev`

### Admin dashboard (optional)

The **admin** link in the bottom right opens `/admin`: a 15-minute chart of `check_balance_clicked`
for the user selected on the ATM, read back from PostHog. It refreshes every 30 seconds, or use **Refresh**.
It needs a server-side key in `.env.local`:
1. In PostHog, create a **Personal API key** with only **Query: Read**, limited to your project.
2. In `.env.local`, uncomment and set `POSTHOG_PERSONAL_API_KEY` and `POSTHOG_PROJECT_ID`.
3. Restart `npm run dev`.

New clicks can take up to a minute to show up in PostHog queries.

## Layout
```
server/index.js      Express routes
server/store.js      users, balances, transfers (JSON file)
server/reset.js      npm run reset
server/posthog.js    reads metrics back from PostHog (admin)
client/src/App.jsx   screen routing + user picker
client/src/analytics.js  PostHog setup, identifyUser, track, getFeatureFlagFor (track + flags can act as any user)
client/src/api.v2.js API client v2 (A/B test): api.js + 1-2 s client-side delay on transfer
client/src/components/SelectUser.jsx
client/src/admin/Admin.jsx  admin dashboard + charts
client/src/screens/  Home, Balance, Amount, Payee, Confirm, Processing, Complete
```
