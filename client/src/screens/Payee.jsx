export default function Payee({ payees, onPick, onCancel }) {
  return (
    <div className="stack">
      <p className="prompt">WHO ARE YOU SENDING MONEY TO?</p>
      <div className="menu">
        {payees.length === 0 && <p className="dim">NO ONE ELSE IS HERE YET</p>}
        {payees.map((p) => (
          <button key={p.id} className="btn" onClick={() => onPick(p)}>
            ▶ {p.name.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="menu row">
        <button className="btn" onClick={onCancel}>
          CANCEL
        </button>
      </div>
    </div>
  );
}
