import { useState } from 'react';
import { deleteTripDeep } from '../db.js';
import { Avatar, EmptyState, ThemeToggle } from './ui.jsx';
import TripForm from './TripForm.jsx';

export default function TripList({ trips, onOpen, onChanged }) {
  const [showForm, setShowForm] = useState(false);
  const [armedDelete, setArmedDelete] = useState(null);

  const remove = async (id) => {
    await deleteTripDeep(id);
    setArmedDelete(null);
    onChanged();
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="wordmark">
          <span className="wordmark-dot" /> Trip Splitter
        </div>
        <div className="spacer" />
        <ThemeToggle />
      </header>

      <main className="content">
        <h1 className="page-title">Your trips</h1>

        {trips && trips.length === 0 && (
          <EmptyState
            icon="🧭"
            title="No trips yet"
            hint="Create a trip, add your friends, and start splitting expenses."
          />
        )}

        <div className="trip-grid">
          {(trips ?? []).map((trip) => (
            <div className="card trip-card" key={trip.id}>
              <button className="trip-card-main" onClick={() => onOpen(trip.id)}>
                <div className="trip-card-name">{trip.name}</div>
                <div className="chip-row">
                  {trip.participants.map((p, i) => (
                    <span className="chip" key={p}>
                      <Avatar name={p} index={i} size={20} />
                      {p}
                    </span>
                  ))}
                </div>
              </button>
              <div className="trip-card-actions">
                {armedDelete === trip.id ? (
                  <button
                    className="pill-btn danger small"
                    onClick={() => remove(trip.id)}
                    onBlur={() => setArmedDelete(null)}
                  >
                    Delete forever?
                  </button>
                ) : (
                  <button
                    className="pill-btn ghost small"
                    onClick={() => setArmedDelete(trip.id)}
                  >
                    Delete
                  </button>
                )}
                <button
                  className="pill-btn tonal small"
                  onClick={() => onOpen(trip.id)}
                >
                  Open →
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>

      <div className="bottom-bar">
        <button className="pill-btn primary fab" onClick={() => setShowForm(true)}>
          + New trip
        </button>
      </div>

      {showForm && (
        <TripForm onClose={() => setShowForm(false)} onSaved={onChanged} />
      )}
    </div>
  );
}
