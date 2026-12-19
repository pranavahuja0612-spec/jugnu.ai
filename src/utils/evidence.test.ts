import { describe, expect, it } from 'vitest';
import type { InsightDraft } from '../services/schemas';
import type { Entry } from '../types';
import { buildInsights, capAnswerConfidence, capConfidence, resolveEvidence, resolveQuote } from './evidence';

const entry = (id: string, date: string | null, text: string): Entry => ({
  id,
  date,
  text,
  source: 'notes.txt',
  lifeArea: 'physical',
  isPrivate: false,
});

const ENTRIES = [
  entry('E1', '2026-03-22', 'Slept five hours. Didn’t call Papa, again.'),
  entry('E2', '2026-08-15', 'Slept eight hours and fixed the bug.'),
];

const draft = (entryIds: string[]): InsightDraft => ({
  kind: 'pattern',
  title: 'Sleep shapes the work',
  finding: 'Better sleep came with better work.',
  lifeArea: 'physical',
  confidence: 'strong',
  evidence: entryIds.map((entryId) => ({ entryId, quote: 'slept' })),
});

describe('resolveQuote', () => {
  const text = ENTRIES[0]?.text ?? '';

  it.each(['DIDN’T CALL PAPA, AGAIN.', "didn't call papa again", '“Didn’t call Papa – again!”'])(
    'returns the source wording for %s',
    (suggested) => {
      expect(resolveQuote(suggested, text)).toBe('Didn’t call Papa, again.');
    },
  );

  it('falls back to the entry text when the wording does not match', () => {
    expect(resolveQuote('I felt wonderful all week', text)).toBe(text);
  });
});

describe('resolveEvidence', () => {
  it('removes unknown entry IDs and takes the date from the entry', () => {
    const refs = [
      { entryId: 'E99', quote: 'invented' },
      { entryId: 'E2', quote: 'slept eight hours' },
    ];
    expect(resolveEvidence(refs, ENTRIES)).toEqual([
      { entryId: 'E2', date: '2026-08-15', quote: 'Slept eight hours' },
    ]);
  });
});

describe('buildInsights', () => {
  it('caps an insight with one distinct entry at thin', () => {
    expect(buildInsights([draft(['E1', 'E1'])], ENTRIES)[0]?.confidence).toBe('thin');
  });

  it('lowers a Strong claim to Moderate when two entries support it', () => {
    expect(buildInsights([draft(['E1', 'E2'])], ENTRIES)[0]?.confidence).toBe('moderate');
  });

  it('drops a draft that cites no real entry', () => {
    const insights = buildInsights([draft(['E99']), draft(['E2'])], ENTRIES);
    expect(insights).toHaveLength(1);
    expect(insights[0]?.evidence[0]?.entryId).toBe('E2');
  });
});

describe('Strong evidence', () => {
  const cite = (...ids: string[]) => ids.map((entryId) => ({ entryId, date: null, quote: 'q' }));

  it('needs three entries behind an insight', () => {
    expect(capConfidence('strong', cite('E1', 'E2'))).toBe('moderate');
    expect(capConfidence('strong', cite('E1', 'E2', 'E3'))).toBe('strong');
  });

  it('needs a well-backed answer with no weak points', () => {
    const solid = { evidence: cite('E1', 'E2', 'E3') };
    expect(capAnswerConfidence('strong', [solid])).toBe('strong');
    expect(capAnswerConfidence('strong', [solid, { evidence: cite('E4') }])).toBe('moderate');
    expect(capAnswerConfidence('strong', [{ evidence: cite('E1', 'E2') }, { evidence: cite('E3', 'E4') }])).toBe('moderate');
    expect(capAnswerConfidence('strong', [])).toBe('thin');
  });
});
