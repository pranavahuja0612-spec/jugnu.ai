import type { ReactNode } from 'react';
import type { GardenFocus, LifeArea } from '../types';
import type { ZoneLook } from '../utils/gardenState';

/** Centre of each landmark's base in the drawing. Further back means higher up. */
const SPOTS: Record<LifeArea, readonly [x: number, y: number]> = {
  work: [400, 150],
  money: [190, 205],
  physical: [612, 205],
  people: [400, 270],
  mental: [205, 345],
  joy: [600, 345],
  growth: [400, 395],
};

const C = {
  wood: '#8a5c3d', stone: '#8f97ab', leaf: '#4f9468', bright: '#9fd67a', dry: '#7d7350', gold: '#e8ab34',
  amber: '#ffb938', fire: '#ff7a2a', harsh: '#ff5a2a', cream: '#f6ecd6', water: '#2a6a92', bloom: '#ff9d78', dull: '#59627a',
};
const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Simple outlines of the same seven landmarks. Each tier adds parts, as in 3D. */
const DRAW: Record<LifeArea, (look: ZoneLook) => ReactNode> = {
  people: ({ tier }) => (
    <>
      {range(tier * 2).map((i) => (
        <rect key={i} x={i % 2 ? 34 : -56} y={-6 - Math.floor(i / 2) * 16} width="22" height="9" rx="4" fill={C.wood} />
      ))}
      <path d="M-24 0 L24 -8 M24 0 L-24 -8" stroke={C.wood} strokeWidth="8" strokeLinecap="round" />
      <g transform={`scale(${0.55 + tier * 0.2})`}>
        <path d="M0 -66 C26 -36 24 -6 0 -4 C-24 -6 -26 -36 0 -66Z" fill={C.fire} />
        <path d="M0 -42 C14 -24 13 -6 0 -5 C-13 -6 -14 -24 0 -42Z" fill={C.amber} />
      </g>
    </>
  ),
  mental: ({ tier, isStrained }) => (
    <>
      <ellipse rx="62" ry="22" fill={C.water} stroke={C.stone} strokeWidth="6" />
      {isStrained ? (
        [14, 28, 42].map((r) => <ellipse key={r} rx={r} ry={r * 0.34} fill="none" stroke={C.cream} strokeWidth="2" />)
      ) : (
        <ellipse cx="-14" cy="-4" rx="14" ry="5" fill={C.cream} />
      )}
      {range(tier * 2).map((i) => (
        <ellipse key={i} cx="66" cy={-12 - i * 11} rx={18 - i * 2.2} ry="6" fill={i % 2 ? '#aab2c6' : C.stone} />
      ))}
      {range((tier - 1) * 2).map((i) => (
        <g key={i} transform={`translate(${-30 + i * 22} ${i % 2 ? 10 : 5})`}>
          <ellipse rx="10" ry="4" fill={C.leaf} />
          <circle cy="-4" r="4" fill={tier === 3 ? C.bloom : C.cream} />
        </g>
      ))}
    </>
  ),
  physical: ({ tier, isStrained }) => (
    <>
      <rect x="-64" y="-8" width="128" height="10" fill={C.stone} />
      {range(5).map((i) => (
        <path
          key={i}
          d={`M${-40 + i * 20} -8 q${isStrained ? 12 : 0} ${-8 * tier} 0 ${-12 * tier}`}
          stroke={tier === 3 ? C.bright : tier === 2 ? C.leaf : C.dry}
          strokeWidth={4 + tier * 2}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <path
        d="M-52 -8 V-46 L0 -74 L52 -46 V-8 M-52 -46 H52 M0 -74 V-8"
        fill={tier === 3 ? '#bfe8dc55' : '#bfe8dc22'}
        stroke={C.cream}
        strokeWidth="3"
      />
    </>
  ),
  money: ({ tier, isStrained }) => (
    <>
      <path d="M-14 0 Q-6 -40 -8 -60 H8 Q6 -40 14 0Z" fill={C.wood} />
      <path d="M-38 0 V-60 M36 0 V-60 M-24 0 V-60" stroke={C.wood} strokeWidth="3" />
      {[[0, -86, 34], [-38, -72, 26], [38, -72, 26], [-18, -104, 24], [22, -104, 24]].slice(0, 2 + tier).map(([x = 0, y = 0, r = 20], i) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={tier === 1 ? C.dry : i % 2 ? C.gold : C.leaf} />
      ))}
      {range((tier - 1) * 3).map((i) => (
        <path key={i} d={`M${-48 + i * 19} -58 v14`} stroke={C.amber} strokeWidth="7" strokeLinecap="round" />
      ))}
      {isStrained && range(4).map((i) => <rect key={i} x={-50 + i * 30} y={-30 + (i % 2) * 14} width="8" height="4" fill={C.gold} />)}
    </>
  ),
  work: ({ tier, isStrained }) => (
    <>
      <rect x="24" y="-88" width="14" height="34" fill={C.stone} />
      <rect x="-46" y="-44" width="92" height="44" fill={C.wood} />
      <path d="M-58 -42 L0 -84 L58 -42Z" fill="#5d4130" />
      <rect x="-32" y="-34" width="26" height="20" fill={isStrained && tier < 3 ? C.harsh : tier > 1 ? C.amber : C.dull} />
      <rect x="12" y="-32" width="20" height="32" fill="#3a2a20" />
      {range(tier - 1).map((i) => (
        <circle key={i} cx={-44 + i * 88} cy="-50" r="5" fill={C.amber} />
      ))}
    </>
  ),
  joy: ({ tier }) => (
    <>
      <path d="M-46 0 L-36 -74 L-26 0 M46 0 L36 -74 L26 0 M-44 -74 H44" stroke={C.wood} strokeWidth="6" strokeLinecap="round" fill="none" />
      <g transform={`rotate(${(tier - 1) * 9} 0 -74)`}>
        <path d="M-16 -74 V-22 M16 -74 V-22" stroke={C.cream} strokeWidth="2" />
        <rect x="-22" y="-24" width="44" height="7" fill={C.wood} />
      </g>
      {range((tier - 1) * 5).map((i) => (
        <circle key={i} cx={-40 + i * 9} cy={-82 + (i % 2) * 5} r="4" fill={C.amber} />
      ))}
      {range(tier * 2).map((i) => (
        <circle key={i} cx={-60 + i * 24} cy={4 + (i % 2) * 5} r="4" fill={C.bloom} />
      ))}
    </>
  ),
  growth: ({ tier }) => (
    <>
      {range(5).map((i) => (
        <ellipse key={i} cx={-70 + i * 35} cy={(i % 2) * 9} rx="13" ry="5" fill="#9a927f" />
      ))}
      {range(6).map((i) => (
        <g key={i} transform={`translate(${-80 + i * 32} ${(i % 2) * 6 - 4})`}>
          <path d="M0 0 V-30" stroke={C.wood} strokeWidth="4" />
          <rect x="-6" y="-42" width="12" height="13" fill={i < tier * 2 - 1 ? C.amber : C.dull} />
        </g>
      ))}
    </>
  ),
};

/** One landmark on its own, with nothing known about it yet. */
export const Landmark = ({ area, tier }: Pick<ZoneLook, 'area' | 'tier'>) =>
  DRAW[area]({ area, tier, moodLabel: '', isFoggy: true, isStrained: false, hasHiddenPath: false, fireflyCount: 0, keepsakeCount: 0 });

interface Garden2DProps {
  looks: ZoneLook[];
  jarCount: number;
  focus: GardenFocus;
}

/** The same garden as a flat drawing, for browsers without WebGL. The buttons below it do the work. */
export function Garden2D({ looks, jarCount, focus }: Garden2DProps) {
  const byDepth = [...looks].sort((a, b) => SPOTS[a.area][1] - SPOTS[b.area][1]);
  return (
    <svg viewBox="0 0 800 450" aria-hidden="true" focusable="false" data-testid="garden-2d" className="size-full bg-night">
      {range(40).map((i) => (
        <circle key={i} cx={(i * 197) % 800} cy={(i * 83) % 440} r={i % 5 ? 1.2 : 2.2} fill={C.cream} opacity="0.7" />
      ))}
      <ellipse cx="400" cy="300" rx="368" ry="136" fill="#343a52" />
      <ellipse cx="400" cy="284" rx="368" ry="134" fill="#24504a" />
      {byDepth.map((look) => {
        const [x, y] = SPOTS[look.area];
        return (
          <g key={look.area} data-area={look.area} data-tier={look.tier} transform={`translate(${x} ${y})`}>
            {focus === look.area && <ellipse rx="92" ry="32" fill="none" stroke={C.amber} strokeWidth="4" />}
            {DRAW[look.area](look)}
            {look.hasHiddenPath && <path d="M70 18 l8 6 l-8 6 l-8 -6Z M92 28 l6 5 l-6 5 l-6 -5Z" fill={C.bloom} />}
            {range(look.fireflyCount).map((i) => (
              <circle
                key={i}
                cx={Math.cos(i * 2.4) * 64}
                cy={-46 + Math.sin(i * 1.9) * 34}
                r="3.5"
                fill={C.amber}
                className="jugnu-glow"
              />
            ))}
            {look.isFoggy && (
              <path d="M-78 -18 H56 M-58 -38 H78 M-70 2 H66" stroke="#aebbd6" strokeOpacity="0.5" strokeWidth="13" strokeLinecap="round" />
            )}
          </g>
        );
      })}
      <g transform="translate(500 300)">
        {focus === 'jar' && <ellipse rx="34" ry="12" fill="none" stroke={C.amber} strokeWidth="4" />}
        <rect x="-14" y="-38" width="28" height="36" rx="5" fill="#a9cbe044" stroke="#a9cbe0" strokeWidth="3" />
        <rect x="-11" y="-46" width="22" height="8" fill={C.gold} />
        {range(Math.min(jarCount, 6)).map((i) => (
          <circle key={i} cx={-7 + (i % 3) * 7} cy={-28 + Math.floor(i / 3) * 12} r="2.6" fill="#d6efff" />
        ))}
      </g>
    </svg>
  );
}
