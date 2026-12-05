import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(here, '..');
// State lives outside the code. Set DATA_DIR to keep balances somewhere else.
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT_DIR, 'data'));
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const STARTING_BALANCE = 1000;

// user_id is 1..n, in this order.
export const USER_NAMES = [
  'Aisulu',
  'Aiym',
  'Aktan',
  'Alexander',
  'Azhar',
  'Bakyt',
  'Bolot',
  'Eldar',
  'Firuz',
  'Meerim',
];

function seedState() {
  const accounts = {};
  USER_NAMES.forEach((name, i) => {
    const id = i + 1;
    accounts[id] = { id, name, balance: STARTING_BALANCE };
  });
  return { accounts, transfers: [] };
}

function writeState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // Write to a temp file, then rename, so a crash never leaves half a file behind.
  const tmp = `${STATE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_FILE);
}

export function getState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    const fresh = seedState();
    writeState(fresh);
    console.log(`[store] seeded new state at ${STATE_FILE}`);
    return fresh;
  }
}

export function updateState(mutator) {
  const state = getState();
  mutator(state);
  writeState(state);
  return state;
}

export function resetState() {
  writeState(seedState());
  console.log(`[store] state reset: ${USER_NAMES.length} users at $${STARTING_BALANCE}`);
}

export function listUsers() {
  return Object.values(getState().accounts).map(({ id, name }) => ({ id, name }));
}

export function getAccountsView(userId) {
  const state = getState();
  const me = state.accounts[userId] || null;
  const payees = Object.values(state.accounts)
    .filter((a) => a.id !== me?.id)
    .map(({ id, name }) => ({ id, name }));
  return { me, payees };
}

const round = (n) => Math.round(n * 100) / 100;

export function transfer(fromId, toId, amount) {
  let balance;
  updateState((s) => {
    const from = s.accounts[fromId];
    const to = s.accounts[toId];
    if (!from) throw new Error('Unknown account');
    if (!to) throw new Error('Unknown payee');
    if (from.id === to.id) throw new Error('Cannot transfer to yourself');
    if (amount > from.balance) throw new Error('Insufficient funds');
    from.balance = round(from.balance - amount);
    to.balance = round(to.balance + amount);
    balance = from.balance;
    s.transfers.push({ ts: new Date().toISOString(), from: from.id, to: to.id, amount });
  });
  console.log(`[transfer] ${fromId} -> ${toId}: ${amount}`);
  return { balance };
}
