import { useMemo, type ReactNode } from 'react';
import type { Entry, Insight, LifeArea } from '../types';
import { formatDate } from '../utils/dates';
import { buildGarden, type PlotLight } from '../utils/garden';
import { AREA_LABEL, countLabel } from '../utils/labels';
import { Button } from './ui';

const MAX_SHOWN_ENTRIES = 6;
const MARIGOLD_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const LIGHT_LABEL: Record<PlotLight, string> = {
  dark: 'No light yet',
  faint: 'A little light',
  soft: 'Some light',
  bright: 'Well lit',
};

const FIREFLY_COUNT: Record<PlotLight, number> = {
  dark: 0,
  faint: 1,
  soft: 3,
  bright: 5,
};

const FIREFLY_SPOTS: Record<LifeArea, readonly [number, number][]> = {
  people: [
    [20, 32],
    [98, 38],
    [14, 72],
    [104, 74],
    [61, 22],
  ],
  work: [
    [16, 36],
    [104, 42],
    [14, 68],
    [106, 70],
    [46, 16],
  ],
  rest: [
    [20, 40],
    [102, 34],
    [18, 78],
    [106, 86],
    [52, 18],
  ],
  money: [
    [16, 30],
    [104, 52],
    [16, 70],
    [104, 102],
    [58, 16],
  ],
  joy: [
    [16, 30],
    [104, 30],
    [16, 76],
    [104, 76],
    [60, 10],
  ],
  growth: [
    [20, 34],
    [102, 34],
    [14, 92],
    [104, 96],
    [42, 20],
  ],
};

interface PlantColors {
  stem: string;
  bloom: string;
  firefly: string;
  ground: string;
}

function colorsFor(light: PlotLight, isSelected: boolean): PlantColors {
  const firefly = isSelected ? '#a8620a' : '#ffb938';
  const ground = '#56626a';
  if (light === 'dark') return { stem: '#56626a', bloom: '#56626a', firefly, ground };
  if (isSelected) {
    if (light === 'faint') return { stem: '#6b6654', bloom: '#6b6654', firefly, ground };
    return { stem: '#2f6b4f', bloom: '#a8620a', firefly, ground };
  }
  if (light === 'faint') return { stem: '#8c8672', bloom: '#8c8672', firefly, ground };
  if (light === 'soft') return { stem: '#7fae8a', bloom: '#d9c48f', firefly, ground };
  return { stem: '#8fc79b', bloom: '#ffb938', firefly, ground };
}

function drawPlant(area: LifeArea, colors: PlantColors): ReactNode {
  switch (area) {
    case 'people':
      return (
        <>
          <path d="M36 128 Q35 92 45 62" fill="none" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <path d="M84 128 Q85 94 76 70" fill="none" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <path d="M37 104 Q21 96 22 83 Q34 87 37 104 Z" fill={colors.stem} />
          <path d="M83 106 Q99 98 98 85 Q86 89 83 106 Z" fill={colors.stem} />
          <circle cx="46" cy="52" r="14" fill={colors.bloom} />
          <circle cx="46" cy="52" r="4.5" fill={colors.stem} />
          <circle cx="76" cy="62" r="12" fill={colors.bloom} />
          <circle cx="76" cy="62" r="4" fill={colors.stem} />
        </>
      );
    case 'work':
      return (
        <>
          <line x1="36" y1="128" x2="36" y2="52" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <line x1="60" y1="128" x2="60" y2="40" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <line x1="84" y1="128" x2="84" y2="72" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <path d="M36 106 Q23 96 20 82" fill="none" stroke={colors.stem} strokeWidth="6" strokeLinecap="round" />
          <path d="M60 96 Q72 86 73 74" fill="none" stroke={colors.stem} strokeWidth="6" strokeLinecap="round" />
          <path d="M84 108 Q97 98 100 86" fill="none" stroke={colors.stem} strokeWidth="6" strokeLinecap="round" />
          <rect x="31" y="36" width="10" height="18" rx="5" fill={colors.bloom} />
          <rect x="55" y="22" width="10" height="20" rx="5" fill={colors.bloom} />
          <rect x="79" y="56" width="10" height="18" rx="5" fill={colors.bloom} />
        </>
      );
    case 'rest':
      return (
        <>
          <path d="M22 124 Q56 96 98 118 Q62 130 22 124 Z" fill={colors.stem} />
          <path
            d="M42 128 C38 82 42 36 66 36 C76 36 78 44 76 54"
            fill="none"
            stroke={colors.stem}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M76 50 C60 52 54 70 50 88 Q63 94 74 87 Q86 94 98 86 C94 68 90 52 76 50 Z"
            fill={colors.bloom}
          />
        </>
      );
    case 'money':
      return (
        <>
          <path d="M48 128 Q54 88 66 42" fill="none" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <line x1="52" y1="104" x2="34" y2="94" stroke={colors.stem} strokeWidth="6" strokeLinecap="round" />
          <line x1="57" y1="88" x2="80" y2="80" stroke={colors.stem} strokeWidth="6" strokeLinecap="round" />
          <line x1="60" y1="68" x2="40" y2="56" stroke={colors.stem} strokeWidth="6" strokeLinecap="round" />
          <line x1="66" y1="44" x2="78" y2="38" stroke={colors.stem} strokeWidth="6" strokeLinecap="round" />
          <circle cx="28" cy="90" r="11" fill={colors.bloom} />
          <circle cx="88" cy="78" r="11" fill={colors.bloom} />
          <circle cx="34" cy="52" r="11" fill={colors.bloom} />
          <circle cx="82" cy="36" r="11" fill={colors.bloom} />
        </>
      );
    case 'joy':
      return (
        <>
          <line x1="60" y1="128" x2="60" y2="62" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <path d="M60 106 Q42 96 36 84" fill="none" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <path d="M60 98 Q78 88 84 76" fill="none" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          {MARIGOLD_ANGLES.map((angle) => (
            <ellipse
              key={angle}
              cx="60"
              cy="34"
              rx="8.5"
              ry="14"
              fill={colors.bloom}
              transform={`rotate(${angle} 60 52)`}
            />
          ))}
          <circle cx="60" cy="52" r="11" fill={colors.stem} />
        </>
      );
    case 'growth':
      return (
        <>
          <line x1="60" y1="128" x2="60" y2="68" stroke={colors.stem} strokeWidth="7" strokeLinecap="round" />
          <path d="M58 98 C34 94 18 78 24 62 C42 64 56 78 58 98 Z" fill={colors.stem} />
          <path d="M62 90 C86 86 102 70 96 54 C78 56 64 70 62 90 Z" fill={colors.stem} />
          <path
            d="M60 68 C60 44 78 36 82 48 C85 58 72 64 66 56 C62 51 66 45 71 48"
            fill="none"
            stroke={colors.bloom}
            strokeWidth="7"
            strokeLinecap="round"
          />
        </>
      );
  }
}

function PlantFigure({ area, light, isSelected }: { area: LifeArea; light: PlotLight; isSelected: boolean }) {
  const colors = colorsFor(light, isSelected);
  const fireflies = FIREFLY_SPOTS[area].slice(0, FIREFLY_COUNT[light]);
  return (
    <svg viewBox="0 0 120 140" aria-hidden="true" focusable="false" className="h-36 w-full max-w-32 shrink-0">
      <line x1="8" y1="128" x2="112" y2="128" stroke={colors.ground} strokeWidth="6" strokeLinecap="round" />
      {drawPlant(area, colors)}
      {fireflies.map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r={3.5}
          fill={colors.firefly}
          className={light === 'bright' ? 'jugnu-glow' : undefined}
        />
      ))}
    </svg>
  );
}

export function NightGarden({
  entries,
  insights,
  selected,
  onSelect,
}: {
  entries: Entry[];
  insights: Insight[];
  selected: LifeArea | null;
  onSelect: (area: LifeArea | null) => void;
}) {
  const plots = useMemo(() => buildGarden(entries, insights), [entries, insights]);
  const selectedEntries = selected ? entries.filter((entry) => entry.lifeArea === selected) : [];
  const shownEntries = selectedEntries.slice(0, MAX_SHOWN_ENTRIES);
  const remainingCount = selectedEntries.length - shownEntries.length;

  return (
    <section aria-labelledby="night-garden-title">
      <h3 id="night-garden-title" className="font-display text-3xl font-extrabold sm:text-4xl">
        Your night garden
      </h3>
      <p className="mt-1 text-lg text-muted">
        Each plant is one part of your life. More light means you wrote more about it, not that it went better.
      </p>

      <div className="mt-5 border-2 border-line bg-raised p-4 sm:p-6">
        <div role="group" aria-label="Life areas in your night garden" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {plots.map((plot) => {
            const isSelected = selected === plot.area;
            const areaName = AREA_LABEL[plot.area];
            const countsText = `${countLabel(plot.entryCount, 'entry', 'entries')}, ${countLabel(plot.insightCount, 'insight')}`;
            const lightText = LIGHT_LABEL[plot.light];
            return (
              <button
                key={plot.area}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${areaName}: ${countsText}, ${lightText.toLowerCase()}`}
                onClick={() => onSelect(isSelected ? null : plot.area)}
                className={`flex min-h-11 cursor-pointer flex-col items-center p-3 text-center transition-colors ${
                  isSelected ? 'bg-cream text-night' : 'text-cream hover:bg-surface'
                }`}
              >
                <PlantFigure area={plot.area} light={plot.light} isSelected={isSelected} />
                <span className="mt-2 font-display text-2xl leading-tight font-bold">{areaName}</span>
                <span className={`mt-1 text-base ${isSelected ? 'text-night' : 'text-muted'}`}>{countsText}</span>
                <span
                  className={`mt-1 text-base font-bold ${
                    isSelected ? 'text-night' : plot.light === 'bright' ? 'text-amber' : 'text-muted'
                  }`}
                >
                  {lightText}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Announces only the short summary, not every entry in the list below. */}
      <p aria-live="polite" className="sr-only">
        {selected && `Showing ${AREA_LABEL[selected]}, ${countLabel(selectedEntries.length, 'entry', 'entries')}`}
      </p>
      <div className={selected ? 'mt-5 border-2 border-line bg-surface p-6' : undefined}>
        {selected && (
          <>
            <h4 className="font-display text-2xl font-bold sm:text-3xl">
              {AREA_LABEL[selected]}: {countLabel(selectedEntries.length, 'entry', 'entries')}
            </h4>
            {shownEntries.length > 0 ? (
              <>
                <ul className="mt-4 space-y-3">
                  {shownEntries.map((entry) => (
                    <li key={entry.id} className="bg-night p-4">
                      <p className="text-base text-muted">
                        <span>{formatDate(entry.date)}</span>
                        {entry.isPrivate && <span className="font-bold text-private"> (private)</span>}
                      </p>
                      <p className="mt-1 font-serif text-lg leading-snug text-cream">{entry.text}</p>
                    </li>
                  ))}
                </ul>
                {remainingCount > 0 && (
                  <p className="mt-4 text-base text-muted">And {remainingCount} more in Your Year.</p>
                )}
              </>
            ) : (
              <p className="mt-4 text-lg text-muted">
                Nothing recorded here. It may have been quiet, or just not written down.
              </p>
            )}
            <div className="mt-5">
              <Button size="small" onClick={() => onSelect(null)}>
                Show the whole garden
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
