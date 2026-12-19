import { LIFE_AREAS, type Entry, type Insight, type LifeArea } from '../types';

export type PlotLight = 'dark' | 'faint' | 'soft' | 'bright';

export interface Plot {
  area: LifeArea;
  entryCount: number;
  insightCount: number;
  light: PlotLight;
}

function plotLight(entryCount: number, busiestCount: number): PlotLight {
  if (entryCount <= 0) return 'dark';
  if (entryCount === 1) return 'faint';
  const ratio = busiestCount > 0 ? entryCount / busiestCount : 0;
  // Two entries are never bright, even if two is the highest count in the year.
  if (ratio >= 0.6 && entryCount >= 3) return 'bright';
  if (ratio >= 0.25) return 'soft';
  return 'faint';
}

/** Counts entries and insights in one pass each and returns all six plots in LIFE_AREAS order. */
export function buildGarden(entries: Entry[], insights: Insight[]): Plot[] {
  const entryCounts: Record<LifeArea, number> = {
    people: 0,
    work: 0,
    rest: 0,
    money: 0,
    joy: 0,
    growth: 0,
  };
  const insightCounts: Record<LifeArea, number> = {
    people: 0,
    work: 0,
    rest: 0,
    money: 0,
    joy: 0,
    growth: 0,
  };

  for (const entry of entries) entryCounts[entry.lifeArea] += 1;
  for (const insight of insights) insightCounts[insight.lifeArea] += 1;

  let busiestCount = 0;
  for (const area of LIFE_AREAS) {
    if (entryCounts[area] > busiestCount) busiestCount = entryCounts[area];
  }

  return LIFE_AREAS.map((area) => ({
    area,
    entryCount: entryCounts[area],
    insightCount: insightCounts[area],
    light: plotLight(entryCounts[area], busiestCount),
  }));
}
