export type MascotState = 'bright' | 'dim' | 'tilt' | 'private';

const LOOK: Record<MascotState, { sky: string; glow: string; text: string }> = {
  bright: { sky: '#2c3c63', glow: '#ffb938', text: 'border-amber text-amber' },
  dim: { sky: '#1d2846', glow: '#80673a', text: 'border-muted text-cream' },
  tilt: { sky: '#8a3d22', glow: '#ffb938', text: 'border-coral text-coral' },
  private: { sky: '#31507a', glow: '#31507a', text: 'border-private text-private' },
};

/** Jugnu, an original firefly: one rounded body, two colours, peeking in from the lower left. Goes inside an SVG. */
export function JugnuBody({ state }: { state: MascotState }) {
  const { glow } = LOOK[state];
  return (
    <g transform={state === 'tilt' ? 'rotate(13 44 70)' : undefined}>
      <g stroke="#f6ecd6" strokeWidth="11" strokeLinecap="round" fill="none">
        <path d="M31 30 Q27 19 17 17" />
        <path d="M56 28 Q60 17 71 17" />
      </g>
      <ellipse cx="83" cy="72" rx="15" ry="21" fill="#f6ecd6" transform="rotate(-28 83 72)" />
      <path d="M2 112 V62 C2 36 20 22 43 22 C67 22 82 38 82 62 V112 Z" fill="#f6ecd6" />
      <path className={state === 'bright' ? 'jugnu-glow' : undefined} d="M14 112 C14 84 26 74 43 74 C60 74 71 84 71 112 Z" fill={glow} />
      {state === 'private' ? (
        <g stroke="#14191c" strokeWidth="6" strokeLinecap="round" fill="none">
          <path d="M22 51 Q29 58 36 51" />
          <path d="M50 51 Q57 58 64 51" />
        </g>
      ) : (
        <g fill="#14191c">
          <circle cx="29" cy="51" r="6" />
          <circle cx="57" cy="51" r={state === 'tilt' ? 8 : 6} />
        </g>
      )}
    </g>
  );
}

export function JugnuFigure({ state, className = 'size-11' }: { state: MascotState; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>
      <rect width="100" height="100" fill={LOOK[state].sky} />
      <JugnuBody state={state} />
    </svg>
  );
}

/** The mascot always comes with words, so its meaning never depends on colour or expression. */
export function JugnuMascot({ state, label }: { state: MascotState; label: string }) {
  return (
    <span className={`inline-flex items-center gap-3 border-2 pr-3 text-base font-bold ${LOOK[state].text}`}>
      <JugnuFigure state={state} />
      {label}
    </span>
  );
}
