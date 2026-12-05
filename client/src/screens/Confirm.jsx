import { money } from '../api.js';

export default function Confirm({ balance, amount, payee, onConfirm, onCancel }) {
  const remaining = Math.round((balance - amount) * 100) / 100;
  return (
    <div className="stack">
      <p className="prompt">PLEASE REVIEW AND CONFIRM YOUR TRANSFER</p>
      <table className="receipt">
        <tbody>
          <tr>
            <td>INITIAL BALANCE</td>
            <td>{money(balance)}</td>
          </tr>
          <tr>
            <td>TRANSFER TO {payee.name.toUpperCase()}</td>
            <td>{money(amount)}</td>
          </tr>
          <tr className="total">
            <td>REMAINING BALANCE</td>
            <td>{money(remaining)}</td>
          </tr>
        </tbody>
      </table>
      <div className="menu row">
        <button className="btn" onClick={onCancel}>
          CANCEL
        </button>
        <button className="btn primary" autoFocus onClick={onConfirm}>
          CONFIRM ▶
        </button>
      </div>
    </div>
  );
}
