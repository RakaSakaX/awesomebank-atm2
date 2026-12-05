export default function Home({ me, onBalance, onTransfer }) {
  return (
    <div className="stack">
      <p className="prompt">WELCOME{me?.name ? `, ${me.name.toUpperCase()}` : ''}</p>
      <p className="dim">PLEASE SELECT A TRANSACTION</p>
      <div className="menu">
        {/* TODO: when CHECK BALANCE is clicked, send a 'check_balance_clicked' event to PostHog
            with track() from ../analytics.js, including { user_id: me?.id }, then call onBalance(). */}
        <button className="btn" onClick={onBalance}>
          ▶ CHECK BALANCE
        </button>
        <button className="btn" onClick={onTransfer}>
          ▶ TRANSFER MONEY
        </button>
      </div>
    </div>
  );
}
