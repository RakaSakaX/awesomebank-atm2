import { track } from '../analytics.js';

export default function Home({ me, onBalance, onTransfer }) {
  return (
    <div className="stack">
      <p className="prompt">WELCOME{me?.name ? `, ${me.name.toUpperCase()}` : ''}</p>
      <p className="dim">PLEASE SELECT A TRANSACTION</p>
      <div className="menu">
        <button
          className="btn"
          onClick={() => {
            track('check_balance_clicked', { user_id: me?.id });
            onBalance();
          }}
        >
          ▶ CHECK BALANCE
        </button>
        <button className="btn" onClick={onTransfer}>
          ▶ TRANSFER MONEY
        </button>
      </div>
    </div>
  );
}
