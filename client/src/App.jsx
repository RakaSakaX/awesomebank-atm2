import { useEffect, useState } from 'react';
import { api, getUserId, setUserId } from './api.js';
import { identifyUser } from './analytics.js';
import SelectUser from './components/SelectUser.jsx';
import Home from './screens/Home.jsx';
import Balance from './screens/Balance.jsx';
import Amount from './screens/Amount.jsx';
import Payee from './screens/Payee.jsx';
import Confirm from './screens/Confirm.jsx';
import Processing from './screens/Processing.jsx';
import Complete from './screens/Complete.jsx';

export default function App() {
  const [userId, setUser] = useState(getUserId);
  const [picking, setPicking] = useState(!getUserId()); // first visit: show the modal
  const [screen, setScreen] = useState('home');
  const [accounts, setAccounts] = useState(null);
  const [amount, setAmount] = useState(null);
  const [payee, setPayee] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function refresh() {
    if (!getUserId()) return;
    try {
      setAccounts(await api.accounts());
      setError('');
    } catch (err) {
      setError(err.message === 'Unknown user' ? '' : 'ATM offline. Is the server running?');
      if (err.message === 'Unknown user') setPicking(true);
    }
  }

  // First load only. Switching users loads in pickUser.
  useEffect(() => {
    const id = getUserId();
    if (id) identifyUser({ id });
    refresh();
  }, []);

  function home() {
    setAmount(null);
    setPayee(null);
    setResult(null);
    refresh();
    setScreen('home');
  }

  function pickUser(user) {
    identifyUser(user, getUserId());
    setUserId(user.id);
    setUser(user.id);
    setPicking(false);
    setAccounts(null);
    setAmount(null);
    setPayee(null);
    setResult(null);
    setScreen('home');
    refresh(); // load now: picking the same user again doesn't change userId, so the effect won't rerun
  }

  let body;
  if (error) body = <p className="error">{error}</p>;
  else if (!userId) body = <p className="dim">PLEASE SELECT A USER</p>;
  else if (!accounts) body = <p className="blink">LOADING...</p>;
  else if (screen === 'home')
    body = <Home me={accounts.me} onBalance={() => setScreen('balance')} onTransfer={() => setScreen('amount')} />;
  else if (screen === 'balance') body = <Balance onHome={home} />;
  else if (screen === 'amount')
    body = (
      <Amount
        onNext={(value) => {
          setAmount(value);
          setScreen('payee');
        }}
        onCancel={home}
      />
    );
  else if (screen === 'payee')
    body = (
      <Payee
        payees={accounts.payees}
        onPick={(p) => {
          setPayee(p);
          setScreen('confirm');
        }}
        onCancel={home}
      />
    );
  else if (screen === 'confirm')
    body = (
      <Confirm
        balance={accounts.me.balance}
        amount={amount}
        payee={payee}
        onConfirm={() => setScreen('processing')}
        onCancel={home}
      />
    );
  else if (screen === 'processing')
    body = (
      <Processing
        amount={amount}
        payee={payee}
        onDone={(r) => {
          setResult(r);
          setScreen('complete');
        }}
        onClose={home}
      />
    );
  else if (screen === 'complete') body = <Complete result={result} onClose={home} />;

  return (
    <div className="atm">
      <div className="screen">
        <header className="title">
          <button className="user-btn" onClick={() => setPicking(true)} aria-label="Select user" title="Select user">
            <PersonIcon />
          </button>
          AwesomeBank ATM
        </header>
        <main className="content">{body}</main>
        {picking && <SelectUser currentId={userId} onPick={pickUser} onClose={userId ? () => setPicking(false) : null} />}
      </div>
      <a className="admin-link" href="/admin">
        admin
      </a>
    </div>
  );
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
    </svg>
  );
}
