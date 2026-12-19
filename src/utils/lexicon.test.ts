import { describe, expect, it } from 'vitest';
import { classifyLifeArea } from './lexicon';

describe('classifyLifeArea', () => {
  it.each([
    ['hours worked: 246 · expenses inr: 31800 · days off: 1', 'work'],
    ['Income drop: the retainer ended', 'money'],
    ['Cooked with Papa and laughed a lot.', 'joy'],
    ['Slept eight hours', 'physical'],
    ['Nothing matches this', 'growth'],
  ])('files "%s" under %s', (text, area) => {
    expect(classifyLifeArea(text)).toBe(area);
  });
});
