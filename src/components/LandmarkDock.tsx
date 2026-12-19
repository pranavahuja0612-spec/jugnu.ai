import { BookOpen, Flame, Hammer, Leaf, Lock, Moon, PartyPopper, TreeDeciduous, type LucideIcon } from 'lucide-react';
import { memo } from 'react';
import type { GardenFocus, GardenState, GardenView, LifeArea } from '../types';
import { lookOf } from '../utils/gardenState';
import { AREA_DETAIL, AREA_LABEL, countLabel, LANDMARK_NAME, TIER_LABEL } from '../utils/labels';

const ICON: Record<LifeArea, LucideIcon> = {
  people: Flame,
  mental: Moon,
  physical: Leaf,
  money: TreeDeciduous,
  work: Hammer,
  joy: PartyPopper,
  growth: BookOpen,
};

interface LandmarkDockProps {
  garden: GardenState;
  view: GardenView;
  focus: GardenFocus;
  onFocus: (focus: GardenFocus) => void;
}

const BASE = 'flex min-h-28 cursor-pointer flex-col items-start gap-1 border-2 p-3 text-left';

/** Every landmark as a real button, so the garden works fully by keyboard and screen reader. */
export const LandmarkDock = memo(function LandmarkDock({ garden, view, focus, onFocus }: LandmarkDockProps) {
  return (
    <div
      role="group"
      aria-label="Landmarks"
      className="grid grid-cols-2 gap-2 border-x-2 border-b-2 border-line bg-surface p-2 sm:grid-cols-4 xl:grid-cols-8"
    >
      {garden.zones.map((zone) => {
        const { area, confidence } = zone;
        const { tier, moodLabel, isFoggy } = lookOf(zone, view);
        const isSelected = focus === area;
        const Icon = ICON[area];
        const mood = `${view === 'ahead' ? 'Forecast mood' : 'Mood'}: ${moodLabel}`;
        return (
          <button
            key={area}
            type="button"
            aria-pressed={isSelected}
            aria-label={`${AREA_LABEL[area]}, ${LANDMARK_NAME[area]}. ${AREA_DETAIL[area]}. ${mood}. ${confidence} evidence${isFoggy ? ', misty' : ''}. Tier ${tier} of 3, ${TIER_LABEL[tier]}`}
            onClick={() => onFocus(isSelected ? null : area)}
            className={`${BASE} ${isSelected ? 'border-amber bg-amber text-night' : 'border-line bg-night text-cream hover:border-cream'}`}
          >
            <span className="flex items-center gap-2 font-display text-lg font-bold">
              <Icon aria-hidden size={20} /> {AREA_LABEL[area]}
            </span>
            <span aria-hidden className="flex gap-1">
              {[1, 2, 3].map((step) => (
                <span key={step} className={`h-2 w-5 border-2 border-current ${step <= tier ? 'bg-current' : ''}`} />
              ))}
            </span>
            <span className="text-base leading-tight font-bold">{moodLabel}</span>
            <span className={`text-sm ${isSelected ? '' : 'text-muted'}`}>
              {TIER_LABEL[tier]}
              {isFoggy && ', misty'}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={focus === 'jar'}
        aria-label={`Secret Jar, ${countLabel(garden.jarCount, 'locked item')}`}
        onClick={() => onFocus(focus === 'jar' ? null : 'jar')}
        className={`${BASE} border-private ${focus === 'jar' ? 'bg-private text-night' : 'bg-night text-private hover:border-cream'}`}
      >
        <span className="flex items-center gap-2 font-display text-lg font-bold">
          <Lock aria-hidden size={20} /> Jar
        </span>
        <span className="text-base leading-tight font-bold">{garden.jarCount} locked</span>
        <span className="text-sm">Never in the Story</span>
      </button>
    </div>
  );
});
