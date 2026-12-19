import type { LifeArea } from '../types';
import { Landmark } from './Garden2D';
import { JugnuBody } from './JugnuMascot';

/** Back to front: where each area stands, and its size. The campfire is the People area. */
const SPOTS: readonly [area: LifeArea, x: number, y: number, size: number][] = [
  ['work', 330, 218, 0.95],
  ['physical', 530, 226, 0.95],
  ['money', 150, 262, 1],
  ['joy', 690, 300, 1.05],
  ['people', 425, 372, 1.3],
  ['mental', 660, 432, 1.15],
  ['growth', 440, 500, 1.1],
];
const PINES = [[20, 200, 1.1], [70, 180, 1.4], [232, 172, 1.2], [428, 160, 1.3], [462, 172, 0.9], [612, 182, 1.2], [655, 196, 0.9], [752, 196, 1.5]] as const;
const FIREFLIES = [[245, 190], [372, 265], [560, 300], [610, 160], [505, 415], [735, 385], [300, 300], [180, 160]] as const;
const STARS = Array.from({ length: 34 }, (_, index) => [(index * 197) % 800, (index * 61) % 170, index % 5 ? 1.2 : 2.2] as const);

/** The garden before any notes: everything waits in the mist, and only the campfire is lit. Decorative, and plain SVG. */
export function MistyGarden() {
  return (
    <figure className="overflow-hidden border-2 border-line bg-night">
      <svg viewBox="0 0 800 560" aria-hidden="true" focusable="false" data-testid="misty-garden" className="block w-full">
        <defs>
          <radialGradient id="firelight">
            <stop offset="0" stopColor="#ffb938" stopOpacity="0.6" />
            <stop offset="0.45" stopColor="#ff7a2a" stopOpacity="0.2" />
            <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
          </radialGradient>
          <filter id="mist" x="-30%" y="-150%" width="160%" height="400%">
            <feGaussianBlur stdDeviation="13" />
          </filter>
        </defs>
        {STARS.map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} fill="#f6ecd6" opacity="0.7" />
        ))}
        <circle cx="690" cy="72" r="30" fill="#f6ecd6" />
        <circle cx="703" cy="64" r="27" fill="#0f1730" />
        <path d="M0 210 L110 150 L230 196 L360 138 L500 190 L640 142 L800 202 V330 H0Z" fill="#17233f" />
        {PINES.map(([x, y, size]) => (
          <path key={x} transform={`translate(${x} ${y}) scale(${size})`} d="M0 -62 L16 -34 H9 L24 -8 H12 L30 22 H-30 L-12 -8 H-24 L-9 -34 H-16Z" fill="#1b3a40" />
        ))}
        <path d="M0 246 Q400 150 800 246 V560 H0Z" fill="#1d4541" />
        <path d="M0 330 Q400 232 800 330 V560 H0Z" fill="#235049" />
        <ellipse cx="425" cy="352" rx="330" ry="190" fill="url(#firelight)" className="jugnu-glow" />
        {SPOTS.map(([area, x, y, size], index) => (
          <g key={area}>
            <g transform={`translate(${x} ${y}) scale(${size})`} opacity={area === 'people' ? 1 : 0.62}>
              <Landmark area={area} tier={area === 'people' ? 3 : 1} />
            </g>
            <g className="mist" style={{ animationDelay: `-${index * 2.3}s` }}>
              <g filter="url(#mist)" fill="#b9c6dd">
                <ellipse cx={x - 22} cy={y - (area === 'people' ? -14 : 24)} rx="96" ry="14" opacity="0.65" />
                <ellipse cx={x + 26} cy={y + (area === 'people' ? 24 : 4)} rx="104" ry="17" opacity="0.8" />
              </g>
            </g>
          </g>
        ))}
        {FIREFLIES.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="3.5" fill="#ffb938" className="jugnu-glow" />
        ))}
        {/* Jugnu leans in from the near corner, beside the fire. */}
        <g transform="translate(34 292) scale(2.6)">
          <JugnuBody state="bright" />
        </g>
      </svg>
      <figcaption className="border-t-2 border-line bg-surface p-4 text-lg">
        Seven parts of your year are still in the mist. Your notes clear it.
      </figcaption>
    </figure>
  );
}
