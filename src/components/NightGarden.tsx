import { Trees } from 'lucide-react';
import { Component, lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Workspace } from '../hooks/useWorkspace';
import type { GardenView } from '../types';
import type { GardenFrame } from '../utils/gardenScene';
import { lookOf } from '../utils/gardenState';
import { AREA_LABEL, countLabel, TIER_LABEL } from '../utils/labels';
import { canUseWebGL } from '../utils/webgl';
import { Garden2D } from './Garden2D';
import { GardenDrawer } from './GardenDrawer';
import { LandmarkDock } from './LandmarkDock';
import { Button } from './ui';

/** Three.js is large, so it is only downloaded when someone enters the 3D garden. */
const NightGarden3D = lazy(() => import('./NightGarden3D'));

const VIEWS: { id: GardenView; label: string; note: string }[] = [
  { id: 'year', label: 'This Year', note: 'Evidence' },
  { id: 'ahead', label: 'Year Ahead', note: 'Garden Forecast' },
];
const LABELS = { ...AREA_LABEL, jar: 'Secret Jar' };

/** If the 3D code cannot load or crashes, the flat drawing takes its place. */
class CanvasBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}

export function NightGarden({ workspace }: { workspace: Workspace }) {
  const { garden, gardenFocus, insights, dares, planIsCurrent, busy, actions } = workspace;
  const [view, setView] = useState<GardenView>('year');
  const [can3D, setCan3D] = useState(canUseWebGL);
  // The flat drawing shows first. The 3D code is only downloaded when someone asks for it.
  const [isEntered, setIsEntered] = useState(false);
  const switchTo2D = useCallback(() => setCan3D(false), []);

  const frame = useMemo((): GardenFrame | null => {
    if (!garden) return null;
    const focused = garden.zones.find((zone) => zone.area === gardenFocus);
    const holdsPrivate = gardenFocus === 'jar' || insights.some((insight) => insight.lifeArea === gardenFocus && insight.isPrivate);
    const isDim = focused?.isFoggy && view === 'year';
    return {
      looks: garden.zones.map((zone) => lookOf(zone, view)),
      jarCount: garden.jarCount,
      focus: gardenFocus,
      jugnu: holdsPrivate ? 'private' : focused?.hasReshaped ? 'tilt' : isDim ? 'dim' : 'bright',
      labels: LABELS,
    };
  }, [garden, gardenFocus, insights, view]);
  if (!garden || !frame) return null;

  const isDrafting = busy.includes('plan');
  const changeView = (next: GardenView) => {
    setView(next);
    // The forecast is built from the plan, so the first look ahead drafts one.
    if (next === 'ahead' && !planIsCurrent && !isDrafting && insights.length > 0) void actions.buildPlan();
  };
  const flat = <Garden2D looks={frame.looks} jarCount={frame.jarCount} focus={gardenFocus} />;
  const zone = garden.zones.find((item) => item.area === gardenFocus);

  return (
    <section aria-labelledby="night-garden-title">
      <h3 id="night-garden-title" className="font-display text-3xl font-extrabold sm:text-4xl">
        Your night garden
      </h3>
      <p className="mt-1 max-w-4xl text-lg text-muted">
        Landmarks bloom with clear evidence and the dares you keep. Mist means the evidence is thin. This is a picture of your
        notes, never a score of your life.
      </p>
      {garden.isTender && (
        <p className="mt-3 max-w-4xl border-l-4 border-private pl-4 text-lg">
          Some of your notes hold something heavy, so the garden stays quiet and puts no keepsakes on show.
        </p>
      )}

      <div className="relative mt-5 border-2 border-line bg-night">
        <div role="group" aria-label="Garden time" className="z-10 grid grid-cols-2 sm:absolute sm:top-3 sm:left-3 sm:flex">
          {VIEWS.map(({ id, label, note }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              aria-label={`${label} (${note})`}
              onClick={() => changeView(id)}
              className={`min-h-12 cursor-pointer border-2 px-4 py-2 text-lg leading-tight font-bold ${
                view === id ? 'border-amber bg-amber text-night' : 'border-line bg-night text-cream hover:border-cream'
              }`}
            >
              {label} <span className="block text-sm font-normal">({note})</span>
            </button>
          ))}
        </div>
        <div className="h-[26rem] sm:h-[34rem] lg:h-[38rem]">
          {isEntered && can3D ? (
            <CanvasBoundary fallback={flat}>
              <Suspense fallback={<p className="flex size-full items-center justify-center text-xl text-muted">Lighting the garden…</p>}>
                <NightGarden3D frame={frame} onFocus={actions.focusGarden} onFail={switchTo2D} />
              </Suspense>
            </CanvasBoundary>
          ) : (
            flat
          )}
        </div>
        {can3D && !isEntered && (
          <div className="border-t-2 border-line bg-surface p-3">
            <Button variant="primary" className="w-full" onClick={() => setIsEntered(true)}>
              <Trees aria-hidden size={22} /> Enter the 3D garden
            </Button>
          </div>
        )}
        {view === 'ahead' && (
          <p
            role="note"
            className="border-t-2 border-line bg-surface px-4 py-3 text-lg sm:absolute sm:top-3 sm:right-3 sm:max-w-xs sm:border-2"
          >
            {dares.length > 0
              ? `A forecast, not a finding: your garden if you keep all ${countLabel(dares.length, 'dare')}.`
              : isDrafting
                ? 'Drafting your dares…'
                : 'There are no dares to forecast from yet.'}
          </p>
        )}
      </div>
      <LandmarkDock garden={garden} view={view} focus={gardenFocus} onFocus={actions.focusGarden} />
      <p aria-live="polite" className="sr-only">
        {zone &&
          `${AREA_LABEL[zone.area]}: ${TIER_LABEL[view === 'ahead' ? zone.forecastTier : zone.tier]}, ${countLabel(zone.fireflyCount, 'firefly', 'fireflies')}`}
      </p>
      <GardenDrawer view={view} workspace={workspace} />
    </section>
  );
}
