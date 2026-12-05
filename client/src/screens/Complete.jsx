import { money } from '../api.js';

export default function Complete({ result, onClose }) {
  return (
    <div className="stack">
      <p className="big">TRANSFER COMPLETE</p>
      {result && <p className="dim">NEW BALANCE: {money(result.balance)}</p>}
      <div className="menu">
        <button className="btn" autoFocus onClick={onClose}>
          CLOSE
        </button>
      </div>
    </div>
  );
}
