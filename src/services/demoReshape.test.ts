import { describe, expect, it } from 'vitest';
import { loadSample } from '../data/samples';
import { buildInsights } from '../utils/evidence';
import { demoReflection, demoReshape } from './demoEngine';

describe('demoReshape', () => {
  const entries = loadSample('rich');
  const insights = buildInsights(demoReflection(entries).insights, entries);
  const joyInsight = insights.find((insight) => insight.lifeArea === 'joy');

  it('adds E9 and gives moderate confidence when two or more words match', () => {
    expect(joyInsight).toBeDefined();
    const reshaped = demoReshape(joyInsight!, 'I want more Sundays cooking with Papa', entries);

    expect(reshaped.confidence).toBe('moderate');
    expect(reshaped.evidence.some((item) => item.entryId === 'E9')).toBe(true);
  });

  it('adds nothing and stays thin when only one word matches', () => {
    expect(joyInsight).toBeDefined();
    const reshaped = demoReshape(joyInsight!, 'I phoned every owner back', entries);

    expect(reshaped.confidence).toBe('thin');
    expect(reshaped.evidence).toHaveLength(joyInsight!.evidence.length);
  });

  it('never adds a private entry as backing evidence', () => {
    expect(joyInsight).toBeDefined();
    const privateIds = new Set(entries.filter((entry) => entry.isPrivate).map((entry) => entry.id));
    const reshaped = demoReshape(joyInsight!, 'Burnout exhaustion anxiety doctor', entries);

    expect(reshaped.evidence.some((item) => privateIds.has(item.entryId))).toBe(false);
  });
});
