import { describe, expect, it } from 'vitest';
import { loadSample } from '../data/samples';
import { demoReflection } from '../services/demoEngine';
import { LIFE_AREAS, type Confidence, type Entry, type Insight, type LifeArea, type PlanAction } from '../types';
import { buildInsights } from './evidence';
import { MAX_FIREFLIES, buildDares, computeGardenState, dareKey, lookOf } from './gardenState';

const makeEntry = (id: string, text: string, lifeArea: LifeArea = 'people', isPrivate = false): Entry => ({
  id,
  date: '2026-05-01',
  text,
  source: 'notes.txt',
  lifeArea,
  isPrivate,
});

const makeInsight = (
  id: string,
  lifeArea: LifeArea,
  entryIds: string[],
  overrides: Partial<Insight> = {},
): Insight => ({
  id,
  kind: 'pattern',
  title: 'Pattern',
  finding: 'Finding',
  lifeArea,
  confidence: 'moderate',
  evidence: entryIds.map((entryId) => ({ entryId, date: '2026-05-01', quote: 'quote' })),
  isPrivate: false,
  userNote: null,
  ...overrides,
});

const makePlan = (insightId: string, action = 'Do one thing'): PlanAction => ({
  type: 'start',
  action,
  firstStep: 'Start small',
  quarter: 'Q1',
  insightId,
});

describe('computeGardenState', () => {
  it('returns all 7 zones in LIFE_AREAS order for empty input', () => {
    const state = computeGardenState({ entries: [], insights: [], dares: [], confirmed: [] });
    expect(state.zones.map((zone) => zone.area)).toEqual([...LIFE_AREAS]);
    expect(state.jarCount).toBe(0);
    expect(state.isTender).toBe(false);
    for (const zone of state.zones) {
      expect(zone.tier).toBe(1);
      expect(zone.isFoggy).toBe(true);
      expect(zone.tone).toBe('quiet');
      expect(zone.fireflyCount).toBe(0);
    }
  });

  it('applies fog rules based on support count and confidence', () => {
    const entries = [
      makeEntry('E1', 'Note one', 'people'),
      makeEntry('E2', 'Note two', 'people'),
      makeEntry('E3', 'Note three', 'people'),
      makeEntry('E4', 'Note four', 'work'),
      makeEntry('E5', 'Note five', 'work'),
      makeEntry('E6', 'Note six', 'joy'),
    ];
    const insights = [
      makeInsight('I1', 'people', ['E1', 'E2', 'E3'], { confidence: 'thin' }),
      makeInsight('I2', 'work', ['E4', 'E5'], { confidence: 'moderate' }),
      makeInsight('I3', 'joy', ['E6'], { confidence: 'strong' }),
    ];
    const state = computeGardenState({ entries, insights, dares: [], confirmed: [] });
    const byArea = new Map(state.zones.map((zone) => [zone.area, zone]));

    expect(byArea.get('mental')?.isFoggy).toBe(true);
    expect(byArea.get('people')?.isFoggy).toBe(true);
    expect(byArea.get('work')?.isFoggy).toBe(false);
    expect(byArea.get('joy')?.confidence).toBe('thin');
    expect(byArea.get('joy')?.isFoggy).toBe(true);
  });

  it('counts quoted evidence entries as support even when tagged with a different area', () => {
    const entries = [makeEntry('E1', 'Worked late', 'work'), makeEntry('E2', 'Played music', 'joy')];
    const insights = [makeInsight('I1', 'people', ['E1', 'E2'], { confidence: 'moderate' })];
    const state = computeGardenState({ entries, insights, dares: [], confirmed: [] });
    const people = state.zones.find((zone) => zone.area === 'people');

    expect(people?.entryCount).toBe(0);
    expect(people?.supportCount).toBe(2);
    expect(people?.isFoggy).toBe(false);
  });

  it.each(LIFE_AREAS)('progresses dares for %s without changing evidenceTier, confidence, or isFoggy', (area) => {
    const entries = [makeEntry('E1', 'First note', area), makeEntry('E2', 'Second note', area)];
    const insights = [makeInsight('I1', area, ['E1', 'E2'], { confidence: 'moderate' })];
    const actions = [makePlan('I1', 'First dare'), makePlan('I1', 'Second dare')];

    const base = computeGardenState({
      entries,
      insights,
      dares: buildDares(actions, insights, []),
      confirmed: [],
    }).zones.find((zone) => zone.area === area);

    const oneCommitted = computeGardenState({
      entries,
      insights,
      dares: buildDares(actions, insights, [dareKey(actions[0]!)]),
      confirmed: [],
    }).zones.find((zone) => zone.area === area);

    const allCommitted = computeGardenState({
      entries,
      insights,
      dares: buildDares(actions, insights, actions.map(dareKey)),
      confirmed: [],
    }).zones.find((zone) => zone.area === area);

    expect(base?.evidenceTier).toBe(2);
    expect(oneCommitted?.tier).toBe(3);
    expect(oneCommitted?.evidenceTier).toBe(base?.evidenceTier);
    expect(oneCommitted?.confidence).toBe(base?.confidence);
    expect(oneCommitted?.isFoggy).toBe(base?.isFoggy);
    expect(allCommitted?.tier).toBe(3);
    expect(allCommitted?.tier).toBe(allCommitted?.forecastTier);
  });

  it('hasHiddenPath is true only for zones with a blind_spot insight', () => {
    const entries = [makeEntry('E1', 'First', 'work'), makeEntry('E2', 'Second', 'joy')];
    const insights = [
      makeInsight('I1', 'work', ['E1'], { kind: 'blind_spot' }),
      makeInsight('I2', 'joy', ['E2'], { kind: 'turning_point' }),
    ];
    const state = computeGardenState({ entries, insights, dares: [], confirmed: [] });
    const byArea = new Map(state.zones.map((zone) => [zone.area, zone]));

    expect(byArea.get('work')?.hasHiddenPath).toBe(true);
    expect(byArea.get('joy')?.hasHiddenPath).toBe(false);
    expect(byArea.get('people')?.hasHiddenPath).toBe(false);
  });

  it('counts fireflies for confirmed insights, reshaped insights, and tended dares up to MAX_FIREFLIES', () => {
    const entries = [makeEntry('E1', 'First note', 'work')];
    const insights = [
      makeInsight('I1', 'work', ['E1']),
      makeInsight('I2', 'work', ['E1'], { userNote: 'My version' }),
    ];
    const action = makePlan('I1', 'Keep it simple');
    const dares = buildDares([action], insights, [dareKey(action)]);
    const state = computeGardenState({ entries, insights, dares, confirmed: ['I1'] });
    const work = state.zones.find((zone) => zone.area === 'work');

    expect(work?.fireflyCount).toBe(4);

    const manyInsights = Array.from({ length: 10 }, (_, index) => makeInsight(`M${index}`, 'people', ['E1']));
    const manyDares = buildDares(
      manyInsights.map((insight, index) => makePlan(insight.id, `Dare ${index}`)),
      manyInsights,
      manyInsights.map((insight, index) => dareKey(makePlan(insight.id, `Dare ${index}`))),
    );
    const capped = computeGardenState({
      entries: [makeEntry('E1', 'Note', 'people')],
      insights: manyInsights,
      dares: manyDares,
      confirmed: manyInsights.map((insight) => insight.id),
    }).zones.find((zone) => zone.area === 'people');

    expect(capped?.fireflyCount).toBe(MAX_FIREFLIES);
  });

  it('counts private entries and private insights in jarCount and excludes private entries from keepsakes', () => {
    const entries = [
      makeEntry('E1', 'Celebrated a huge win.', 'joy', true),
      makeEntry('E2', 'Cooked with Papa and laughed a lot.', 'joy', false),
      makeEntry('E3', 'Quiet day.', 'work', true),
    ];
    const insights = [makeInsight('I1', 'work', ['E3'], { isPrivate: true })];
    const state = computeGardenState({ entries, insights, dares: [], confirmed: [] });
    const joy = state.zones.find((zone) => zone.area === 'joy');

    expect(state.jarCount).toBe(3);
    expect(joy?.keepsakes).toEqual([
      { entryId: 'E2', date: '2026-05-01', quote: 'Cooked with Papa and laughed a lot.' },
    ]);
  });

  it.each([
    'Papa died in March.',
    'The funeral was on Friday.',
    'Grief comes in waves.',
    'Had a panic attack.',
  ])('sets isTender and empties keepsakes in every zone for %s', (tenderText) => {
    const entries = [
      makeEntry('E1', 'Cooked with Papa and laughed a lot.', 'joy'),
      makeEntry('E2', tenderText, 'work'),
    ];
    const state = computeGardenState({ entries, insights: [], dares: [], confirmed: [] });

    expect(state.isTender).toBe(true);
    expect(state.zones.every((zone) => zone.keepsakes.length === 0)).toBe(true);
  });
});

describe('buildDares', () => {
  it('drops plan actions whose insightId is unknown', () => {
    const insight = makeInsight('I1', 'growth', ['E1']);
    const valid = makePlan('I1', 'Read more');
    const unknown = makePlan('I99', 'Missing');
    const dares = buildDares([valid, unknown], [insight], []);

    expect(dares).toHaveLength(1);
    expect(dares[0]?.insightId).toBe('I1');
    expect(dares[0]?.area).toBe('growth');
  });
});

describe('lookOf', () => {
  it('uses forecastTier and hides mist, strain, and hidden path only in ahead view when a dare exists', () => {
    const entries = [
      makeEntry('E1', 'Exhausted and stressed.', 'work'),
      makeEntry('E2', 'Overwhelmed again.', 'work'),
      makeEntry('E3', 'Exhausted and stressed.', 'mental'),
      makeEntry('E4', 'Overwhelmed again.', 'mental'),
    ];
    const insights = [
      makeInsight('I1', 'work', ['E1', 'E2'], { kind: 'blind_spot', confidence: 'thin' as Confidence }),
      makeInsight('I2', 'mental', ['E3', 'E4'], { kind: 'blind_spot', confidence: 'thin' as Confidence }),
    ];
    const dares = buildDares([makePlan('I1', 'Take a break')], insights, []);
    const state = computeGardenState({ entries, insights, dares, confirmed: [] });
    const work = state.zones.find((zone) => zone.area === 'work')!;
    const mental = state.zones.find((zone) => zone.area === 'mental')!;

    expect(lookOf(work, 'ahead')).toMatchObject({
      tier: work.forecastTier,
      isFoggy: false,
      isStrained: false,
      hasHiddenPath: false,
    });
    expect(lookOf(mental, 'ahead')).toMatchObject({
      tier: mental.forecastTier,
      isFoggy: true,
      isStrained: true,
      hasHiddenPath: true,
    });
    expect(lookOf(work, 'year')).toMatchObject({
      tier: work.tier,
      isFoggy: true,
      isStrained: true,
      hasHiddenPath: true,
    });
  });
});

describe('Rich sample coverage', () => {
  it('covers all 7 life areas with at least one insight each', () => {
    const entries = loadSample('rich');
    const insights = buildInsights(demoReflection(entries).insights, entries);
    for (const area of LIFE_AREAS) {
      expect(insights.some((insight) => insight.lifeArea === area)).toBe(true);
    }
  });
});
