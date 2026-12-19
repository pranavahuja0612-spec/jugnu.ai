import { useEffect, useRef } from 'react';
import type { AmbientAudio } from '../services/ambientAudio';
import type { GardenState } from '../types';

/** Rings a chime when the garden improves: a landmark blooms, mist lifts, or something goes in the jar. */
export function useGardenChimes(garden: GardenState | null, audio: AmbientAudio) {
  const last = useRef<GardenState | null>(null);
  useEffect(() => {
    const before = last.current;
    last.current = garden;
    // A garden that has only just appeared has nothing to celebrate yet.
    if (!before || !garden) return;
    const changed = garden.zones.map((zone, index) => ({ zone, old: before.zones[index] }));
    if (changed.some(({ zone, old }) => old && zone.tendedCount > old.tendedCount)) audio.chime('bloom');
    else if (changed.some(({ zone, old }) => old?.isFoggy && !zone.isFoggy)) audio.chime('mist');
    else if (garden.jarCount > before.jarCount || changed.some(({ zone, old }) => old && zone.fireflyCount > old.fireflyCount)) audio.chime('firefly');
  }, [garden, audio]);
}
