import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

export default function Balance({ onHome }) {
  const [balance, setBalance] = useState(null);

  useEffect(() => {
    api.accounts().then((a) => {
      setBalance(a.me.balance);
    });
  }, []);

  return (
    <div className="stack">
      <p className="dim">YOUR AVAILABLE BALANCE</p>
      <p className="big">{balance === null ? <span className="blink">...</span> : money(balance)}</p>
      <div className="menu">
        <button className="btn" onClick={onHome}>
          ◀ HOME
        </button>
      </div>
    </div>
  );
}
