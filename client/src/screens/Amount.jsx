import { useState } from 'react';
import { api } from '../api.js';

export default function Amount({ onNext, onCancel }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      // The server decides what's valid (and can log bad input).
      const { amount } = await api.validateAmount(text);
      onNext(amount);
    } catch (err) {
      setError('PLEASE ENTER A VALID AMOUNT');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <p className="prompt">HOW MUCH WOULD YOU LIKE TO TRANSFER?</p>
      <input
        className="field"
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Transfer amount"
        placeholder="0.00"
      />
      <p className="error" role="alert">{error}</p>
      <div className="menu row">
        <button className="btn" type="button" onClick={onCancel}>
          CANCEL
        </button>
        <button className="btn" type="submit" disabled={busy}>
          NEXT ▶
        </button>
      </div>
    </form>
  );
}
