import { expect, it } from 'vitest';
import { computeGardenState } from './gardenState';
import { MAX_ENTRIES, parseContent } from './parser';
import { createSearchIndex } from './semanticSearch';

const NOTES = [
  'Long week at work, the launch slipped again and I felt drained.',
  'Dinner with Papa, we laughed about the old scooter.',
  'Paid the rent late because two invoices are still open.',
  'Morning run by the lake, slept well for once.',
  'Finished the course on writing and started a small blog.',
];
/** About five times the time measured on a laptop (about 370 ms), so a slower machine still passes. */
const LIMIT_MS = 2_000;

it('parses, indexes, and grows a garden from the largest year allowed within the time limit', () => {
  const text = Array.from({ length: MAX_ENTRIES }, (_, index) => {
    const month = String((index % 12) + 1).padStart(2, '0');
    const day = String((index % 28) + 1).padStart(2, '0');
    return `2026-${month}-${day} ${NOTES[index % NOTES.length]} Note ${index}.`;
  }).join('\n');

  const start = performance.now();
  const { entries } = parseContent(text, 'year.txt');
  const hits = createSearchIndex(entries).search('What drained me?');
  const garden = computeGardenState({ entries, insights: [], dares: [], confirmed: [] });
  const took = performance.now() - start;

  expect(entries).toHaveLength(MAX_ENTRIES);
  expect(hits.length).toBeGreaterThan(0);
  expect(garden.zones).toHaveLength(7);
  expect(took).toBeLessThan(LIMIT_MS);
});
