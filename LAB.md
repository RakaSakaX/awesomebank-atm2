# AwesomeBank ATM Lab

In this lab you'll add product analytics to a small ATM web app using Claude, then check that your
events really arrive in PostHog.

## Setup

### 1. Install the tools

You need:

- **Git**: check with `git --version`
- **Node.js 22 or newer**: check with `node -v` (download from https://nodejs.org if needed)
- **Claude**: Claude Code, or the Claude desktop app

### 2. Download the repo

```bash
git clone https://github.com/RakaSakaX/awesomebank-atm2.git
cd awesomebank-atm2
```

No Git? On the GitHub page, click **Code → Download ZIP**, unzip it, and open a terminal in the
unzipped folder.

### 3. Install the npm modules

```bash
npm install
```

### 4. Start the app

```bash
npm run dev
```

Open http://localhost:5173. The **Select User** window appears: pick a user (each one starts with
$1,000). The person icon in the top left switches users.

### 5. Update your .env.local
* Copy .env.example to your .env.local

```bash
cp .env.example .env.local
```
* **Important** Edit .env.local and add the POSTHOG_PERSONAL_API_KEY that will be and sent to you. This is needed for charts to work
```bash
code .env.local
```

---

## Exercise #1: Log the Check Balance click

**Goal:** every time someone clicks **CHECK BALANCE**, send a `check_balance_clicked` event to
PostHog that says which user clicked.

### Step 1: Ask Claude to make the change

Open Claude in the project folder and give it a prompt like this:

```bash
In client/src/screens/Home.jsx, implement the TODO: when CHECK BALANCE is clicked, send a 'check_balance_clicked' event with track() from analytics.js, with the current user's id as user_id, then open the balance screen.
```

### Step 2: Generate some events

1. Go back to http://localhost:5173. The app reloads by itself.
2. Pick a user, click **CHECK BALANCE** a few times, then **HOME**.
3. Switch to another user and click a few more times.

Note which users you clicked as. You'll look for them next.

### Step 3: Validate the events
Click the small **admin** link in the bottom right of the ATM (or
open http://localhost:5173/admin). It charts `check_balance_clicked` per minute for the last 15 minutes, for the user currently selected on the ATM. Use **↻ Refresh** to update it right away.


## Exercise #2: Monitor transfer response times

**Goal:** every time a transfer runs, send a `transfer_response` event to PostHog that records how
long the transfer took, whether it worked, and who sent how much to whom.

### Step 1: Ask Claude to make the change

Give Claude a prompt like this:
```bash
In client/src/screens/Processing.jsx, implement the TODO in timedTransfer's report(): send a 'transfer_response' event with track() including user_id, to_user_id, amount, duration_ms (time since start), success, api_version and error, passing { userId } as the third argument.
```

### Step 2: Generate some transfers
To create some load. Click the small **admin** link in the bottom right of the ATM and press **SEND LOAD AS \<USER\> (60 SEC)** above the latency graph. 

### Step 3: Validate the metrics
On the admin page, check the latency graph. It shows transfers **sent by the user selected on
the ATM**.
New transfers can take up to a minute to appear. Use **↻ Refresh** to update it.

If the graph stays empty after the load test, your Step 1 change isn't sending `transfer_response`
events yet.

---

## Exercise #3: A/B test a new transfer API

**Goal:** roll out a second version of the API client to half of the users, and measure whether it makes transfers faster or slower. `client/src/api.v2.js` is already written for you. It's a drop-in replacement for `api.js`.

### Step 1: Ask Claude to set up the experiment

Give Claude a prompt like this:
```bash
In client/src/screens/Processing.jsx, implement the TODO in chooseApi(): call getFeatureFlagFor(userId, 'transfer-api-version') and return apiV2 when it's 'test', otherwise apiV1.
```

### Step 2: Generate transfers from all users
On the admin page, click on **SEND LOAD AS ALL USERS (60 SEC)** to simulate the traffic

### Step 3: Compare the versions
Compare traffic on the A/B test admin metrics to see if the experiment was successful or not

If you're using the PostHog connector, you can also ask:
```bash
Using the PostHog connector, compare the average and p95 duration_ms of transfer_response events by api_version over the last 30 minutes.
```