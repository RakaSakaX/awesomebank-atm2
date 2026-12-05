import { useEffect, useRef, useState } from 'react';
import { api, getUserId, money } from '../api.js';
import { timedTransfer } from '../screens/Processing.jsx';

const REFRESH_MS = 30_000;

// Simulated load: about one transfer every LOAD_EVERY_S seconds (each gap varies a little, like
// people would) for LOAD_SECONDS, $1-$5 each, to a random other user. Each one goes through
// timedTransfer() in Processing.jsx, passing the sender, so the request, the PostHog flag and the
// PostHog event are all for that sender: the same code path as a transfer made on the ATM.
//   mode "me":  every transfer is sent by the selected user.
//   mode "all": each transfer is sent by a random user (A/B test: puts traffic on both versions).
const LOAD_SECONDS = 60;
const LOAD_EVERY_S = 1.5;

const randomAmount = () => 1 + Math.floor(Math.random() * 5);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function useSimulatedLoad(onFinished) {
  const [load, setLoad] = useState(null); // { mode, total, sent, ok, failed, running, last }
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function start(mode, { users, me }) {
    if (load?.running) return;
    const senders = mode === 'all' ? users : users.filter((u) => u.id === me?.id);
    if (senders.length === 0 || users.length < 2) return;

    const total = Math.round(LOAD_SECONDS / LOAD_EVERY_S);
    setLoad({ mode, total, sent: 0, ok: 0, failed: 0, running: true, last: '' });
    let finished = 0;

    for (let i = 0; i < total; i++) {
      const jitter = i === 0 ? 0 : (Math.random() * 2 - 1) * 500;
      timers.current.push(
        setTimeout(async () => {
          const from = pick(senders);
          const payee = pick(users.filter((u) => u.id !== from.id));
          const amount = randomAmount();
          const who = mode === 'all' ? `${from.name.toUpperCase()} → ` : 'TO ';
          setLoad((l) => ({ ...l, sent: l.sent + 1, last: `${who}${payee.name.toUpperCase()} ${money(amount)}` }));
          let ok = true;
          try {
            await timedTransfer(amount, payee, from);
          } catch {
            ok = false;
          }
          finished += 1;
          const done = finished === total;
          setLoad((l) => ({ ...l, ok: l.ok + (ok ? 1 : 0), failed: l.failed + (ok ? 0 : 1), running: !done }));
          if (done) onFinished();
        }, Math.max(0, i * LOAD_EVERY_S * 1000 + jitter))
      );
    }
  }

  return [load, start];
}

// Admin dashboard, read back from PostHog via the server (which holds the secret key):
//  1. Check Balance clicks per minute for the selected user, last 15 minutes.
//  2. Transfer API latency for transfers sent by the selected user, last 15 minutes.
export default function Admin() {
  const userId = getUserId();
  const [me, setMe] = useState(null);
  const [users, setUsers] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [latency, setLatency] = useState(null);
  const [ab, setAb] = useState(null);
  const [errors, setErrors] = useState({});
  const [updated, setUpdated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0); // bump to refresh now

  useEffect(() => {
    api.users().then(setUsers).catch(() => {});
  }, []);

  useEffect(() => {
    if (userId)
      api
        .accounts()
        .then((a) => {
          setMe(a.me);
        })
        .catch(() => {});

    let alive = true;
    async function load(fresh) {
      setBusy(true);
      const [clicks, lat, abTest] = await Promise.allSettled([
        userId ? api.adminMetrics(fresh) : Promise.resolve(null),
        userId ? api.adminLatency(fresh) : Promise.resolve(null),
        api.adminAb(fresh),
      ]);
      if (!alive) return;
      if (clicks.status === 'fulfilled') setMetrics(clicks.value);
      if (lat.status === 'fulfilled') setLatency(lat.value);
      if (abTest.status === 'fulfilled') setAb(abTest.value);
      setErrors({
        clicks: clicks.status === 'rejected' ? clicks.reason.message : '',
        latency: lat.status === 'rejected' ? lat.reason.message : '',
        ab: abTest.status === 'rejected' ? abTest.reason.message : '',
      });
      setUpdated(new Date());
      setBusy(false);
    }
    load(reload > 0); // manual refresh asks the server for fresh data
    const timer = setInterval(() => load(false), REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [userId, reload]);

  // After a load run, refresh once PostHog has had a few seconds to take in the new events.
  const [load, startLoad] = useSimulatedLoad(() => setTimeout(() => setReload((n) => n + 1), 10_000));
  const sendMine = () => startLoad('me', { users, me });
  const sendAll = () => startLoad('all', { users, me });

  const notConfigured = metrics?.configured === false || latency?.configured === false || ab?.configured === false;
  const missingList = latency?.missing || metrics?.missing || ab?.missing || [];
  const missing = missingList.join(' AND ');

  return (
    <div className="admin">
      <h1>AwesomeBank Admin</h1>
      <div className="bar">
        <a className="small-btn" href="/">
          ◀ ATM
        </a>
        <span>USER: {me ? `${me.name.toUpperCase()} (#${me.id})` : userId ? `#${userId}` : '-'}</span>
        <button className="small-btn" onClick={() => setReload((n) => n + 1)} disabled={busy}>
          {busy ? 'REFRESHING...' : '↻ REFRESH'}
        </button>
        {updated && <span>UPDATED {updated.toLocaleTimeString()}</span>}
      </div>

      {notConfigured ? (
        <section className="panel">
          <p className="dim">
            POSTHOG NOT CONFIGURED: {missing || 'POSTHOG_PERSONAL_API_KEY AND POSTHOG_PROJECT_ID'} NOT SET. ADD{' '}
            {missingList.length === 1 ? 'IT' : 'THEM'} TO .env.local, THEN RESTART THE SERVER.
          </p>
          {/* Sending load doesn't need the read key, only the charts do. */}
          {userId && <LoadControls mode="me" me={me} load={load} onSendLoad={sendMine} canSendLoad={!!me && users.length > 1} />}
          <LoadControls mode="all" load={load} onSendLoad={sendAll} canSendLoad={users.length > 1} />
        </section>
      ) : (
        <>
          <ClicksPanel userId={userId} metrics={metrics} error={errors.clicks} />
          <LatencyPanel
            userId={userId}
            latency={latency}
            error={errors.latency}
            load={load}
            me={me}
            onSendLoad={sendMine}
            canSendLoad={!!me && users.length > 1}
          />
          <AbPanel ab={ab} error={errors.ab} load={load} onSendLoad={sendAll} canSendLoad={users.length > 1} />
        </>
      )}
    </div>
  );
}

function ClicksPanel({ userId, metrics, error }) {
  let body;
  if (!userId) body = <p className="dim">NO USER SELECTED. PICK ONE ON THE ATM FIRST.</p>;
  else if (error) body = <p className="error">{error}</p>;
  else if (!metrics) body = <p className="blink">LOADING...</p>;
  else
    body = (
      <LineChart points={metrics.points} series={[{ key: 'count', label: 'clicks' }]} label="Check balance clicks per minute" />
    );

  return (
    <section className="panel">
      <h2>
        check_balance_clicked · selected user · 15 min
        {metrics?.configured && <span className="dim"> · {metrics.total} total</span>}
      </h2>
      {body}
    </section>
  );
}


// mode "me": as the selected user. mode "all": as random users (A/B test).
function LoadControls({ mode, me, load, onSendLoad, canSendLoad }) {
  const label =
    mode === 'all'
      ? `SEND LOAD AS ALL USERS (${LOAD_SECONDS} SEC)`
      : `SEND LOAD AS ${me ? me.name.toUpperCase() : 'SELECTED USER'} (${LOAD_SECONDS} SEC)`;
  const mine = load?.mode === mode; // status belongs to this button's run
  return (
    <div className="load-controls">
      <button className="small-btn" onClick={onSendLoad} disabled={!canSendLoad || load?.running}>
        {mine && load.running ? `SENDING LOAD... ${load.sent}${load.total ? '/' + load.total : ''}` : label}
      </button>
      {mine && (
        <span className="dim">
          {load.running
            ? `${load.ok} OK · ${load.failed} FAILED · LAST: ${load.last}`
            : `DONE: ${load.ok + load.failed} SENT · ${load.ok} OK · ${load.failed} FAILED · CHART CATCHES UP WITHIN A MINUTE`}
        </span>
      )}
    </div>
  );
}

function LatencyPanel({ userId, me, latency, error, load, onSendLoad, canSendLoad }) {
  let body;
  if (!userId) body = <p className="dim">NO USER SELECTED. PICK ONE ON THE ATM FIRST.</p>;
  else if (error) body = <p className="error">{error}</p>;
  else if (!latency) body = <p className="blink">LOADING...</p>;
  else {
    const s = latency.summary;
    const ms = (v) => (v === null ? '-' : `${v.toLocaleString()} ms`);
    body = (
      <>
        <div className="stats">
          <Stat label="TRANSFERS" value={s.count} />
          <Stat label="AVG" value={ms(s.avg)} />
          <Stat label="P50" value={ms(s.p50)} />
          <Stat label="P95" value={ms(s.p95)} />
          <Stat label="MAX" value={ms(s.max)} />
          <Stat label="FAILED" value={s.failed} alert={s.failed > 0} />
        </div>
        {s.count === 0 ? (
          <p className="dim">NO TRANSFERS IN THE LAST 15 MINUTES.</p>
        ) : (
          <ScatterChart from={latency.from} to={latency.to} transfers={latency.transfers} />
        )}
      </>
    );
  }

  return (
    <section className="panel">
      <h2>
        transfer_response latency · selected user · 15 min
      </h2>
      {userId && <LoadControls mode="me" me={me} load={load} onSendLoad={onSendLoad} canSendLoad={canSendLoad} />}
      {body}
    </section>
  );
}

const NAMES = ['', 'Aisulu', 'Aiym', 'Aktan', 'Alexander', 'Azhar', 'Bakyt', 'Bolot', 'Eldar', 'Firuz', 'Meerim'];
const userName = (id) => NAMES[id] || `#${id}`;

// A/B test (Exercise #3): v1 (api.js, yellow) vs v2 (api.v2.js, cyan), all users. The PostHog
// flag `transfer-api-version` decides each user's version.
function AbPanel({ ab, error, load, onSendLoad, canSendLoad }) {
  let body;
  if (error) body = <p className="error">{error}</p>;
  else if (!ab) body = <p className="blink">LOADING...</p>;
  else if (ab.transfers.length === 0)
    body = (
      <p className="dim">
        NO TRANSFERS WITH AN api_version IN THE LAST 15 MINUTES. SEND LOAD AS ALL USERS TO PUT TRAFFIC ON BOTH
        VERSIONS (ONCE THE A/B TEST IS SET UP).
      </p>
    );
  else {
    const ms = (v) => (v === null ? '-' : `${v.toLocaleString()} ms`);
    const { v1, v2 } = ab.versions;
    const diff = v1.avg !== null && v2.avg !== null ? v2.avg - v1.avg : null;
    body = (
      <>
        <table className="ab-table">
          <thead>
            <tr>
              <th>API</th>
              <th>USERS</th>
              <th>TRANSFERS</th>
              <th>AVG</th>
              <th>P50</th>
              <th>P95</th>
              <th>MAX</th>
              <th>FAILED</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['v1', v1, 'api.js'],
              ['v2', v2, 'api.v2.js'],
            ].map(([key, s, file]) => (
              <tr key={key} className={key}>
                <td>
                  <span className="swatch" /> {key.toUpperCase()} <span className="dim">{file}</span>
                </td>
                <td>{s.users.length ? s.users.map(userName).join(', ') : '-'}</td>
                <td>{s.count}</td>
                <td>{ms(s.avg)}</td>
                <td>{ms(s.p50)}</td>
                <td>{ms(s.p95)}</td>
                <td>{ms(s.max)}</td>
                <td className={s.failed ? 'error' : ''}>{s.failed}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {diff !== null && (
          <p className="ab-verdict">
            V2 IS {Math.abs(diff).toLocaleString()} MS {diff >= 0 ? 'SLOWER' : 'FASTER'} ON AVERAGE (
            {diff >= 0 ? '+' : '-'}
            {Math.round((Math.abs(diff) / v1.avg) * 100)}%)
          </p>
        )}
        <ScatterChart from={ab.from} to={ab.to} transfers={ab.transfers} />
      </>
    );
  }

  return (
    <section className="panel">
      <h2>A/B test · transfer-api-version flag · api.js (v1) vs api.v2.js (v2) · all users · 15 min</h2>
      <LoadControls mode="all" load={load} onSendLoad={onSendLoad} canSendLoad={canSendLoad} />
      {body}
    </section>
  );
}

function Stat({ label, value, alert }) {
  return (
    <div className={'stat' + (alert ? ' alert' : '')}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

// One yellow dot per transfer: x = when it happened, y = how long it took (ms).
function ScatterChart({ from, to, transfers }) {
  const W = 900;
  const H = 320;
  const pad = { left: 64, right: 16, top: 16, bottom: 36 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const max = Math.max(1, ...transfers.map((t) => t.ms));
  const rough = max / 5;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= rough));
  const top = Math.ceil(max / step) * step;
  const yTicks = [];
  for (let v = 0; v <= top; v += step) yTicks.push(v);

  // Time labels on whole 5-minute marks, plus "now" at the right edge.
  const xTicks = [];
  for (let t = Math.ceil(from / 300_000) * 300_000; t < to - 60_000; t += 300_000) xTicks.push(t);

  const x = (t) => pad.left + ((t - from) / (to - from)) * plotW;
  const y = (v) => pad.top + plotH - (v / top) * plotH;

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Transfer latency, one dot per transfer">
      {yTicks.map((v) => (
        <g key={v}>
          <line className="grid" x1={pad.left} x2={W - pad.right} y1={y(v)} y2={y(v)} />
          <text className="tick" x={pad.left - 10} y={y(v) + 6} textAnchor="end">
            {v.toLocaleString()}
          </text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={t} className="tick" x={x(t)} y={H - 10} textAnchor="middle">
          {fmtTime(t)}
        </text>
      ))}
      <text className="tick" x={W - pad.right} y={H - 10} textAnchor="end">
        {fmtTime(to)}
      </text>
      {transfers.map((t) => (
        <circle key={`${t.ts}-${t.ms}-${t.userId}`} className={'dot' + (t.version === 'v2' ? ' v2' : '')} cx={x(t.ts)} cy={y(t.ms)} r="5">
          <title>{`${new Date(t.ts).toLocaleTimeString()} · ${t.ms.toLocaleString()} ms${t.version ? ' · API ' + t.version.toUpperCase() : ''} · user ${t.userId} → ${t.toUserId} · ${t.ok ? 'OK' : 'FAILED'}`}</title>
        </circle>
      ))}
    </svg>
  );
}

const fmtTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

// One or more lines over the same minutes. Minutes with no value (null) are skipped: the line
// goes straight from one measured minute to the next.
function LineChart({ points, series, unit = '', label }) {
  const W = 900;
  const H = 320;
  const pad = { left: 64, right: 16, top: 16, bottom: 36 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const values = points.flatMap((p) => series.map((s) => p[s.key])).filter((v) => v !== null && v !== undefined);
  const max = Math.max(1, ...values);
  const rough = max / 5;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= rough));
  const top = Math.ceil(max / step) * step;
  const yTicks = [];
  for (let v = 0; v <= top; v += step) yTicks.push(v);

  const x = (i) => pad.left + (points.length === 1 ? 0 : (i / (points.length - 1)) * plotW);
  const y = (v) => pad.top + plotH - (v / top) * plotH;

  const pathFor = (key) =>
    points
      .map((p, i) => [i, p[key]])
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([i, v], n) => `${n ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join(' ');

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {yTicks.map((v) => (
        <g key={v}>
          <line className="grid" x1={pad.left} x2={W - pad.right} y1={y(v)} y2={y(v)} />
          <text className="tick" x={pad.left - 10} y={y(v) + 6} textAnchor="end">
            {v.toLocaleString()}
          </text>
        </g>
      ))}
      {points.map((p, i) =>
        i % 5 === 0 || i === points.length - 1 ? (
          <text
            key={p.minute}
            className="tick"
            x={x(i)}
            y={H - 10}
            textAnchor={i === points.length - 1 ? 'end' : 'middle'}
          >
            {fmtTime(p.minute)}
          </text>
        ) : null
      )}
      {series.map((s) => (
        <g key={s.key} className={s.className}>
          <path className="line" d={pathFor(s.key)} />
          {points.map((p, i) => {
            const v = p[s.key];
            // Clicks: dot only where there were clicks. Latency: dot on every measured minute.
            if (v === null || v === undefined || (!unit && v === 0)) return null;
            return (
              <circle key={p.minute} className="dot" cx={x(i)} cy={y(v)} r="5">
                <title>{`${fmtTime(p.minute)} ${s.label}: ${v.toLocaleString()}${unit ? ' ' + unit : ''}`}</title>
              </circle>
            );
          })}
        </g>
      ))}
    </svg>
  );
}
