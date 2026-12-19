import { describe, expect, it } from 'vitest';
import { loadSample } from '../data/samples';
import type { Insight } from '../types';
import { getPrivacyView, scrubStory } from './privacy';

const ENTRIES = loadSample('rich');
const lockedIds = ENTRIES.filter((entry) => entry.isPrivate).map((entry) => entry.id);
const idOf = (text: string) => ENTRIES.find((entry) => entry.text.includes(text))?.id ?? 'missing';
const LAKE = idOf('by the lake');
const BADMINTON = idOf('Back at badminton');
const COOKED = idOf('Cooked with Papa');

const insight = (id: string, entryIds: string[], changes: Partial<Insight> = {}): Insight => ({
  id,
  kind: 'pattern',
  title: 'Time with people helped',
  finding: 'Good days had company in them.',
  lifeArea: 'people',
  confidence: 'moderate',
  evidence: entryIds.map((entryId) => ({ entryId, date: null, quote: '' })),
  isPrivate: false,
  userNote: null,
  ...changes,
});
const sharedIds = (insights: Insight[]) => getPrivacyView(ENTRIES, insights).shareableInsights.map(({ id }) => id);

describe('getPrivacyView', () => {
  it('starts with the burnout and income entries locked', () => {
    expect(lockedIds).toEqual([idOf('Burnout.'), idOf('Income drop:')]);
  });

  it('never lets a locked entry reach shareable insights', () => {
    const view = getPrivacyView(ENTRIES, [
      insight('I1', [LAKE]),
      ...lockedIds.map((entryId, index) => insight(`I${index + 2}`, [LAKE, entryId])),
    ]);
    expect(view.shareableInsights.map(({ id }) => id)).toEqual(['I1']);
    const cited = view.shareableInsights.flatMap(({ evidence }) => evidence.map(({ entryId }) => entryId));
    expect(cited.filter((entryId) => lockedIds.includes(entryId))).toEqual([]);
    expect(view.openEntries.some((entry) => entry.isPrivate)).toBe(false);
  });

  it('also excludes insights that share evidence with a locked insight', () => {
    const insights = [
      insight('I1', [LAKE, COOKED], { isPrivate: true }),
      insight('I2', [COOKED]),
      insight('I3', [BADMINTON]),
    ];
    expect(sharedIds(insights)).toEqual(['I3']);
  });

  it.each(['Losing Bluebird changed the year.', 'The burnout changed the year.'])(
    'excludes an insight that leaks without citing a locked entry: %s',
    (finding) => {
      expect(sharedIds([insight('I1', [LAKE], { finding }), insight('I2', [LAKE])])).toEqual(['I2']);
    },
  );

  it('adds up the excluded entries and insights', () => {
    const view = getPrivacyView(ENTRIES, [insight('I1', lockedIds), insight('I2', [LAKE])]);
    expect(view).toMatchObject({ excludedEntries: 2, excludedInsights: 1, excludedTotal: 3 });
  });
});

describe('scrubStory', () => {
  it('removes a chapter that echoes a private entry and keeps a safe one', () => {
    const view = getPrivacyView(ENTRIES, [insight('I1', [LAKE]), insight('I2', [BADMINTON])]);
    const safe = { insightId: 'I1', heading: 'Company', body: 'Walks made the evenings lighter.' };
    const story = scrubStory(
      {
        title: 'The Bluebird Year',
        opening: 'A year of small lights.',
        chapters: [safe, { insightId: 'I2', heading: 'Rest', body: 'You were told to take two weeks off.' }],
        closing: 'Onward.',
      },
      view,
    );
    expect(story.chapters).toEqual([safe]);
    expect(story.title).not.toContain('Bluebird');
    expect(story.opening).toBe('A year of small lights.');
  });
});
