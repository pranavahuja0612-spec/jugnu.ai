import { describe, expect, it } from 'vitest';
import { LIFE_AREAS, type Entry, type Insight, type LifeArea } from '../types';
import { buildGarden } from './garden';

const makeEntry = (id: string, lifeArea: LifeArea): Entry => ({
  id,
  date: '2026-04-01',
  text: 'Sample note',
  source: 'notes.txt',
  lifeArea,
  isPrivate: false,
});

const makeInsight = (id: string, lifeArea: LifeArea): Insight => ({
  id,
  kind: 'pattern',
  title: 'Sample insight',
  finding: 'Sample finding',
  lifeArea,
  confidence: 'thin',
  evidence: [{ entryId: 'E1', date: '2026-04-01', quote: 'Sample note' }],
  isPrivate: false,
  userNote: null,
});

function repeatEntries(counts: Partial<Record<LifeArea, number>>): Entry[] {
  const result: Entry[] = [];
  let index = 1;
  for (const area of LIFE_AREAS) {
    const total = counts[area] ?? 0;
    for (let count = 0; count < total; count += 1) {
      result.push(makeEntry(`E${index}`, area));
      index += 1;
    }
  }
  return result;
}

describe('buildGarden', () => {
  it('returns all six dark plots in LIFE_AREAS order for empty input', () => {
    expect(buildGarden([], [])).toEqual(
      LIFE_AREAS.map((area) => ({
        area,
        entryCount: 0,
        insightCount: 0,
        light: 'dark',
      })),
    );
  });

  it('returns six plots in LIFE_AREAS order with entry and insight counts', () => {
    const entries = [
      makeEntry('E1', 'growth'),
      makeEntry('E2', 'work'),
      makeEntry('E3', 'work'),
      makeEntry('E4', 'work'),
      makeEntry('E5', 'people'),
    ];
    const insights = [
      makeInsight('I1', 'work'),
      makeInsight('I2', 'work'),
      makeInsight('I3', 'joy'),
    ];

    expect(buildGarden(entries, insights)).toEqual([
      { area: 'people', entryCount: 1, insightCount: 0, light: 'faint' },
      { area: 'work', entryCount: 3, insightCount: 2, light: 'bright' },
      { area: 'rest', entryCount: 0, insightCount: 0, light: 'dark' },
      { area: 'money', entryCount: 0, insightCount: 0, light: 'dark' },
      { area: 'joy', entryCount: 0, insightCount: 1, light: 'dark' },
      { area: 'growth', entryCount: 1, insightCount: 0, light: 'faint' },
    ]);
  });

  it('applies dark, faint, soft, and bright thresholds relative to the busiest area', () => {
    const entries = repeatEntries({
      work: 10, // busiest: 10/10 = 1.0 -> bright
      money: 6, // 6/10 = 0.60 -> bright (boundary)
      rest: 5, // 5/10 = 0.50 -> soft
      people: 3, // 3/10 = 0.30 -> soft
      joy: 2, // 2/10 = 0.20 -> faint (< 0.25)
      growth: 0, // 0 -> dark
    });

    expect(buildGarden(entries, []).map((plot) => [plot.area, plot.light])).toEqual([
      ['people', 'soft'],
      ['work', 'bright'],
      ['rest', 'soft'],
      ['money', 'bright'],
      ['joy', 'faint'],
      ['growth', 'dark'],
    ]);
  });

  it('treats the 0.25 ratio boundary as soft and below 0.25 as faint', () => {
    const atBoundary = repeatEntries({ work: 8, rest: 2, people: 1 });
    expect(buildGarden(atBoundary, []).map((plot) => [plot.area, plot.light])).toEqual([
      ['people', 'faint'],
      ['work', 'bright'],
      ['rest', 'soft'],
      ['money', 'dark'],
      ['joy', 'dark'],
      ['growth', 'dark'],
    ]);

    const belowBoundary = repeatEntries({ work: 9, rest: 2 });
    expect(buildGarden(belowBoundary, []).find((plot) => plot.area === 'rest')?.light).toBe('faint');
  });

  it('never marks an area with two entries or one entry as bright', () => {
    const twoMax = repeatEntries({ people: 2, work: 1 });
    expect(buildGarden(twoMax, []).map((plot) => [plot.area, plot.light])).toEqual([
      ['people', 'soft'],
      ['work', 'faint'],
      ['rest', 'dark'],
      ['money', 'dark'],
      ['joy', 'dark'],
      ['growth', 'dark'],
    ]);

    const oneMax = repeatEntries({ joy: 1 });
    expect(buildGarden(oneMax, []).find((plot) => plot.area === 'joy')?.light).toBe('faint');
  });
});
