import { describe, expect, it } from 'vitest';
import type { Entry } from '../types';
import { estimateTokens, fitEntries } from './contextBudget';

const makeEntries = (count: number, text = 'A long note about the week. '.repeat(40)) =>
  Array.from({ length: count }, (_, index): Entry => ({
    id: `E${index + 1}`,
    date: '2026-01-01',
    text,
    source: 'notes.txt',
    lifeArea: 'work',
    isPrivate: false,
  }));
const tokensIn = (entries: Entry[]) => entries.reduce((sum, entry) => sum + estimateTokens(entry.text), 0);

describe('fitEntries', () => {
  it('returns the same entries when they already fit', () => {
    const entries = makeEntries(5, 'Short note.');
    expect(fitEntries(entries, 1_000)).toBe(entries);
  });

  it('shortens long notes before dropping any', () => {
    const fitted = fitEntries(makeEntries(10), 1_500);
    expect(fitted).toHaveLength(10);
    expect(fitted[0]?.text).toHaveLength(280);
  });

  it('stays under budget and spreads what it keeps across the year', () => {
    const fitted = fitEntries(makeEntries(5_000), 3_400);
    expect(tokensIn(fitted)).toBeLessThanOrEqual(3_400);
    expect(fitted.length).toBeGreaterThan(10);
    expect(Number(fitted.at(-1)?.id.slice(1))).toBeGreaterThan(4_000);
  });

  it('puts priority entries in first but leaves room for the rest of the year', () => {
    const entries = makeEntries(1_000);
    const ids = fitEntries(entries, 3_400, entries.slice(900).map((entry) => entry.id)).map((entry) => entry.id);
    expect(ids).toContain('E901');
    expect(ids).toContain('E1');
  });

  it('counts non-English text as more expensive', () => {
    expect(estimateTokens('नमस्ते')).toBeGreaterThan(estimateTokens('namaste'));
  });
});
