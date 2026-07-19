import { useState } from 'react';
import { db } from '../db.js';
import { Modal, Avatar } from './ui.jsx';

// Create a new trip, or edit an existing one (rename + manage participants).
// Participants already referenced by an expense cannot be removed.
export default function TripForm({ trip, usedNames = new Set(), onClose, onSaved }) {
  const editing = Boolean(trip);
  const [name, setName] = useState(trip?.name ?? '');
  const [participants, setParticipants] = useState(
    trip?.participants?.length ? [...trip.participants] : ['', '']
  );
  const [error, setError] = useState('');

  const setParticipant = (i, value) => {
    setParticipants((prev) => prev.map((p, idx) => (idx === i ? value : p)));
  };

  const removeParticipant = (i) => {
    setParticipants((prev) => prev.filter((_, idx) => idx !== i));
  };

  const save = async () => {
    const tripName = name.trim();
    const names = participants.map((p) => p.trim()).filter(Boolean);
    if (!tripName) return setError('Give the trip a name.');
    if (names.length < 2) return setError('Add at least two participants.');
    const lower = names.map((n) => n.toLowerCase());
    if (new Set(lower).size !== lower.length)
      return setError('Participant names must be unique.');
    if (editing) {
      const missing = [...usedNames].filter((n) => !names.includes(n));
      if (missing.length > 0)
        return setError(
          `${missing.join(', ')} already appear in expenses and can't be removed.`
        );
      await db.trips.update(trip.id, { name: tripName, participants: names });
    } else {
      await db.trips.add({
        name: tripName,
        participants: names,
        createdAt: Date.now(),
      });
    }
    onSaved();
    onClose();
  };

  return (
    <Modal title={editing ? 'Edit trip' : 'New trip'} onClose={onClose}>
      <label className="field">
        <span className="field-label">Trip name</span>
        <input
          type="text"
          value={name}
          placeholder="e.g. Lake Tahoe Weekend"
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
      </label>

      <span className="field-label">Participants</span>
      <div className="participant-editor">
        {participants.map((p, i) => {
          const locked = editing && usedNames.has(trip.participants[i]) && p === trip.participants[i];
          return (
            <div className="participant-row" key={i}>
              <Avatar name={p || '?'} index={i} />
              <input
                type="text"
                value={p}
                placeholder={`Person ${i + 1}`}
                onChange={(e) => setParticipant(i, e.target.value)}
                disabled={locked}
              />
              <button
                className="icon-btn"
                onClick={() => removeParticipant(i)}
                disabled={locked || participants.length <= 1}
                aria-label={`Remove ${p || `person ${i + 1}`}`}
                title={locked ? 'Used in expenses' : 'Remove'}
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
      <button
        className="pill-btn tonal add-person-btn"
        onClick={() => setParticipants((prev) => [...prev, ''])}
      >
        + Add person
      </button>

      {error && <p className="error-text">{error}</p>}

      <div className="modal-actions">
        <button className="pill-btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="pill-btn primary" onClick={save}>
          {editing ? 'Save changes' : 'Create trip'}
        </button>
      </div>
    </Modal>
  );
}
