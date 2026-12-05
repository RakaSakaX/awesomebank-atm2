import { useEffect, useState } from 'react';
import { api } from '../api.js';

// Modal: one click picks a user and closes it.
// onClose is null on first visit, so the modal can't be dismissed without picking.
export default function SelectUser({ currentId, onPick, onClose }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.users().then(setUsers).catch(() => setError('ATM offline. Is the server running?'));
  }, []);

  return (
    <div className="modal-backdrop" onClick={onClose || undefined}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Select user" onClick={(e) => e.stopPropagation()}>
        <p className="prompt">SELECT USER</p>
        {error && <p className="error">{error}</p>}
        {!users && !error && <p className="blink">LOADING...</p>}
        <div className="user-grid">
          {users?.map((u) => (
            <button
              key={u.id}
              className={'btn' + (u.id === currentId ? ' primary' : '')}
              onClick={() => onPick(u)}
            >
              {u.name.toUpperCase()}
            </button>
          ))}
        </div>
        {onClose && (
          <div className="menu row">
            <button className="btn" onClick={onClose}>
              CANCEL
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
