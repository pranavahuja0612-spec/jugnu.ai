import { describe, expect, it } from 'vitest';
import { DEMO_ANSWERS, DEMO_REFLECTIONS, STARTER_QUESTIONS } from '../data/demoResults';
import { loadSample } from '../data/samples';
import type { Entry, Insight } from '../types';
import { parseContent } from '../utils/parser';
import { demoAnswer, demoPlan, demoReflection } from './demoEngine';

const NOTES = `2026-01-10 Bought a second-hand sitar from Ravi.
2026-03-04 Exhausted after the audit. Skipped lunch again.
2026-03-19 Could not face the sitar. Overwhelmed by invoices.
2026-05-02 Laughed with Asha on the beach.
2026-07-08 Played sitar for Asha and felt proud.
2026-07-30 Moved to a smaller flat in Pune.
2026-09-12 Paid the electrician.`;
const ENTRIES = parseContent(NOTES, 'notes.txt', []).entries;

const textOf = (entries: Entry[], id: string) => entries.find((entry) => entry.id === id)?.text;

describe('demo answers', () => {
  it('finds draining entries that share no word with the question', () => {
    const answer = demoAnswer('What drained me?', ENTRIES);
    const quotes = answer.points.flatMap((point) => point.evidence.map((item) => item.quote));
    expect(quotes).toContain('Exhausted after the audit. Skipped lunch again.');
    expect(quotes).not.toContain('Paid the electrician.');
    expect(answer.points[0]?.label).toBe('Mar 2026');
    expect(answer.missing.join(' ')).toContain('word similarity');
  });

  it('answers a question about a month from that month only', () => {
    const answer = demoAnswer('What happened in July?', ENTRIES);
    expect(answer.points.map((point) => point.label)).toEqual(['Jul 2026']);
    expect(answer.points[0]?.evidence).toHaveLength(2);
  });

  it('says plainly when nothing matches', () => {
    const answer = demoAnswer('Did I visit Antarctica?', ENTRIES);
    expect(answer).toMatchObject({ confidence: 'thin', points: [] });
    expect(answer.headline).toContain('don’t answer this');
  });

  it('keeps one match thin', () => {
    expect(demoAnswer('electrician', ENTRIES)).toMatchObject({
      headline: '1 of 7 entries looks related to your question.',
      confidence: 'thin',
    });
  });
});

describe('demo reflections', () => {
  const { insights, admissions } = demoReflection(ENTRIES);

  it('names a distinctive recurring word', () => {
    expect(insights[0]).toMatchObject({ title: '“Sitar” keeps coming up', confidence: 'strong' });
    expect(insights[0]?.evidence).toHaveLength(3);
  });

  it('quotes only real entries, in answers and reflections', () => {
    const questions = ['What drained me?', 'Who lifted my mood?', 'sitar'];
    const points = questions.flatMap((question) => demoAnswer(question, ENTRIES).points);
    const evidence = [...insights, ...points].flatMap((item) => item.evidence);
    expect(evidence.length).toBeGreaterThan(0);
    for (const item of evidence) expect(textOf(ENTRIES, item.entryId)).toBe(item.quote);
  });

  it('never rates a finding above its evidence', () => {
    for (const { confidence, evidence } of insights) {
      if (evidence.length === 1) expect(confidence).toBe('thin');
      if (evidence.length === 2) expect(confidence).not.toBe('strong');
    }
  });

  it('admits that it cannot explain causes', () => {
    expect(admissions[0]?.gap).toContain('does not explain why');
  });

  it('does not treat spreadsheet labels as themes', () => {
    const csv = 'month,hours_worked\n2026-01,168\n2026-02,212\n2026-03,246\n2026-04,201';
    const rows = parseContent(csv, 'hours.csv', []).entries;
    expect(rows).toHaveLength(4);
    expect(demoReflection(rows).insights.filter(({ title }) => title.includes('“'))).toEqual([]);
  });

  it('handles no entries', () => {
    expect(demoReflection([]).insights).toEqual([]);
  });
});

describe('demo plans', () => {
  const insightQuoting = (quote: string): Insight => ({
    id: 'I1',
    kind: 'pattern',
    title: 'A pattern',
    finding: 'A finding.',
    lifeArea: 'work',
    confidence: 'thin',
    evidence: [{ entryId: 'E1', date: null, quote }],
    isPrivate: false,
    userNote: null,
  });

  it('suggests stopping something only when the evidence shows strain', () => {
    expect(demoPlan([insightQuoting('Overwhelmed by invoices.')]).actions[0]?.type).toBe('stop');
    expect(demoPlan([insightQuoting('Planted tomatoes.')]).actions[0]?.type).toBe('protect');
  });
});

describe('samples', () => {
  it('still return the curated results', () => {
    const rich = loadSample('rich');
    expect(demoReflection(rich)).toBe(DEMO_REFLECTIONS.rich);
    expect(demoReflection(loadSample('thin'))).toBe(DEMO_REFLECTIONS.thin);
    for (const question of STARTER_QUESTIONS) expect(demoAnswer(question, rich)).toBe(DEMO_ANSWERS[question]);
  });
});

describe('the blind spot starter question', () => {
  it('is answered with evidence for a year that is not a prepared rich sample', () => {
    const thin = loadSample('thin');
    const answer = demoAnswer(STARTER_QUESTIONS[2], thin);
    expect(answer.points.length).toBeGreaterThan(0);
    expect(answer.missing.length).toBeGreaterThan(0);
  });
});
