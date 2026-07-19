import { useEffect, useState } from 'react';

// Light / dark theme toggle. Persists to localStorage; index.html applies the
// saved theme before first paint.
export function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => localStorage.getItem('trip-theme') || 'light'
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('trip-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#131314' : '#f8fafd';
  }, [theme]);

  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      className="icon-btn"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      {theme === 'dark' ? '☀️' : '🌙'}
    </button>
  );
}

// ATM-style money input: always shows a fixed "$0.00" mask; typed digits
// shift in from the right (5 → $0.05, 54 → $0.54, 543 → $5.43).
// Works directly in integer cents — no float parsing anywhere.
export function MoneyInput({ cents, onCents, ...rest }) {
  const MAX_CENTS = 9_999_999_999; // $99,999,999.99

  // Keep the caret pinned to the end so the fallback onChange parse is never
  // position-dependent (tapping the left edge of the field must not let
  // digits prepend).
  const pinCaret = (el) => {
    const end = el.value.length;
    if (el.selectionStart !== end || el.selectionEnd !== end) {
      el.setSelectionRange(end, end);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={`$${((cents || 0) / 100).toFixed(2)}`}
      onKeyDown={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        // True ATM behavior, independent of caret position: digits shift in
        // from the right, backspace shifts them back out.
        if (e.key >= '0' && e.key <= '9') {
          e.preventDefault();
          const next = (cents || 0) * 10 + (e.key.charCodeAt(0) - 48);
          if (next <= MAX_CENTS) onCents(next);
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
          e.preventDefault();
          onCents(Math.floor((cents || 0) / 10));
        }
      }}
      onChange={(e) => {
        // Fallback for paste and mobile IMEs that don't send real key values:
        // with the caret pinned to the end, new digits are always appended.
        const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
        onCents(digits ? parseInt(digits, 10) : 0);
        const el = e.target;
        requestAnimationFrame(() => pinCaret(el));
      }}
      onFocus={(e) => {
        const el = e.target;
        requestAnimationFrame(() => pinCaret(el));
      }}
      onSelect={(e) => pinCaret(e.target)}
      {...rest}
    />
  );
}

// NotebookLM-style pastel palette for participant chips/avatars.
const CHIP_COLORS = [
  '#d3e3fd',
  '#c4eed0',
  '#feefc3',
  '#f2d7ee',
  '#ffd8cc',
  '#d7f0f7',
  '#e6e0f8',
  '#fde7e9',
];

export function chipColor(index) {
  return CHIP_COLORS[index % CHIP_COLORS.length];
}

export function Avatar({ name, index, size = 32 }) {
  return (
    <span
      className="avatar"
      style={{
        background: chipColor(index),
        width: size,
        height: size,
        fontSize: size * 0.44,
      }}
      aria-hidden="true"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

// Bottom sheet on mobile, centered dialog on wider screens.
export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal-sheet${wide ? ' modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

// Two-tap inline delete confirmation (no blocking window.confirm dialogs).
export function ConfirmButton({ label, confirmLabel, onConfirm, armed, setArmed, className }) {
  return armed ? (
    <button
      className={`pill-btn danger ${className || ''}`}
      onClick={() => {
        setArmed(false);
        onConfirm();
      }}
      onBlur={() => setArmed(false)}
    >
      {confirmLabel}
    </button>
  ) : (
    <button className={`pill-btn ghost ${className || ''}`} onClick={() => setArmed(true)}>
      {label}
    </button>
  );
}

export function EmptyState({ icon, title, hint }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{hint}</p>
    </div>
  );
}
