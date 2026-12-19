import { describe, expect, it } from 'vitest';
import type { Entry } from '../types';
import { createSearchIndex } from './semanticSearch';

const entry = (id: string, date: string | null, text: string): Entry => ({
  id,
  date,
  text,
  source: 'notes.txt',
  lifeArea: 'growth',
  isPrivate: false,
});

const ENTRIES = [
  entry('E1', '2026-02-03', 'Practised sitar for an hour, then more sitar after dinner.'),
  entry('E2', '2026-04-11', 'Exhausted. Skipped dinner and slept badly.'),
  entry('E3', '2026-07-09', 'Laughed with Asha on a long walk.'),
  entry('E4', '2026-07-21', 'Sold the old sitar and paid the rent.'),
  entry('E5', null, 'आज बहुत थकान थी, पर संगीत सुना।'),
];
const idsFor = (query: string, limit?: number) =>
  createSearchIndex(ENTRIES)
    .search(query, limit)
    .map((hit) => hit.entry.id);

describe('semantic search', () => {
  it('ranks the entry with more on the topic first', () => {
    expect(idsFor('When did I practise sitar?')).toEqual(['E1', 'E4']);
  });

  it('finds related ideas without shared words', () => {
    expect(idsFor('What drained me?').sort()).toEqual(['E2', 'E5']);
    expect(idsFor('Who lifted my mood?')).toEqual(['E3']);
  });

  it('does not read a negated feeling as that feeling', () => {
    const index = createSearchIndex([entry('E1', null, 'Not very happy today.'), entry('E2', null, 'A happy day.')]);
    expect(index.search('joy').map((hit) => hit.entry.id)).toEqual(['E2']);
  });

  it('matches word forms', () => {
    expect(idsFor('walking')).toContain('E3');
    expect(idsFor('skip dinners')[0]).toBe('E2');
  });

  it('searches Hindi text with its combining marks intact', () => {
    expect(idsFor('संगीत कब सुना?')).toEqual(['E5']);
    expect(idsFor('तनाव')).toContain('E2');
  });

  it('matches months, seasons and years to entry dates', () => {
    expect(idsFor('What happened in July?')).toEqual(['E3', 'E4']);
    expect(idsFor('How was the summer?')).toEqual(['E3', 'E4']);
    expect(idsFor('Did I pay rent in July?')[0]).toBe('E4');
    expect(idsFor('What happened in July 2024?')).toEqual([]);
    expect(idsFor('What may happen?')).toEqual([]);
  });

  it('matches an undated entry that names the month', () => {
    const index = createSearchIndex([entry('E1', null, 'In May we planted tomatoes.'), entry('E2', null, 'It may rain.')]);
    expect(index.search('What happened in may?').map((hit) => hit.entry.id)).toEqual(['E1']);
  });

  it('returns nothing for an unrelated or empty query', () => {
    expect(idsFor('quantum chromodynamics')).toEqual([]);
    expect(idsFor('')).toEqual([]);
    expect(createSearchIndex([]).search('sitar')).toEqual([]);
  });

  it('respects the limit, keeps entry order for ties and scores between 0 and 1', () => {
    const twins = createSearchIndex([entry('E1', null, 'Blue kite'), entry('E2', null, 'Blue kite')]).search('kite');
    expect(twins.map((hit) => hit.entry.id)).toEqual(['E1', 'E2']);
    expect(twins.every(({ score }) => score > 0 && score <= 1)).toBe(true);
    expect(idsFor('sitar', 1)).toEqual(['E1']);
  });

  it('reuses the index for the same entries', () => {
    expect(createSearchIndex(ENTRIES)).toBe(createSearchIndex(ENTRIES));
    expect(createSearchIndex([...ENTRIES])).not.toBe(createSearchIndex(ENTRIES));
  });

  it('indexes and searches 5,000 entries quickly', () => {
    const many = Array.from({ length: 5000 }, (_, i) =>
      entry(`E${i + 1}`, '2026-03-01', `Entry ${i} about topic${i % 400}, a late meeting and dinner with friend${i % 90}.`),
    );
    const start = performance.now();
    const hits = createSearchIndex(many).search('topic7', many.length);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(hits).toHaveLength(13);
  });
});
