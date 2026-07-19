// The Divvy lockup: split-network triangle + lowercase wordmark.
// Geometry comes from the app-icon design file (viewBox 96, nodes at
// (48,18)/(20,70)/(76,70), one accent node).
export const DIVVY_ORANGE = '#ec3013';

export function DivvyLogo({ size = 24 }) {
  return (
    <svg
      className="wordmark-logo"
      viewBox="0 0 96 96"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <line x1="48" y1="18" x2="20" y2="70" stroke="currentColor" strokeWidth="7" />
      <line x1="48" y1="18" x2="76" y2="70" stroke="currentColor" strokeWidth="7" />
      <line x1="20" y1="70" x2="76" y2="70" stroke="currentColor" strokeWidth="7" />
      <circle cx="48" cy="18" r="13" fill="currentColor" />
      <circle cx="20" cy="70" r="13" fill="currentColor" />
      <circle cx="76" cy="70" r="13" fill={DIVVY_ORANGE} />
    </svg>
  );
}

export default function DivvyMark() {
  return (
    <div className="wordmark">
      <DivvyLogo />
      <span className="wordmark-text">divvy</span>
    </div>
  );
}
