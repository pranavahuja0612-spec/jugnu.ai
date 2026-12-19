/** Fixed spots, so the sky is the same on every visit. */
const FIREFLIES = [
  [6, 22, 0], [15, 71, 3], [31, 88, 6], [48, 12, 1.5], [67, 83, 4.5], [83, 30, 2], [94, 64, 5.5],
] as const;

/** Still stars and a few slow fireflies behind every step. Purely decorative, and still under reduced motion. */
export function TwilightBackdrop() {
  return (
    <div aria-hidden="true" className="no-print twilight pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {FIREFLIES.map(([left, top, delay]) => (
        <span key={left} className="firefly" style={{ left: `${left}%`, top: `${top}%`, animationDelay: `-${delay}s` }} />
      ))}
    </div>
  );
}
