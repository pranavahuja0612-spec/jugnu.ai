import type { Entry } from '../types';
import { analyseText } from './lexicon';

export interface SearchHit {
  entry: Entry;
  score: number;
}
interface SearchIndex {
  search(query: string, limit?: number): SearchHit[];
}
interface Posting {
  position: number;
  weight: number;
}
interface Period {
  months: Set<number>;
  years: Set<number>;
}

/** Related ideas count for less than shared words. */
const CONCEPT_WEIGHT = 0.6;
/** Keeps entries from the named month in the results, below any that also match the topic. */
const PERIOD_SCORE = 0.05;

const MONTH_PATTERN =
  /\b(jan(?:uary)?|feb(?:ruary)?|march|apr(?:il)?|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi;
/** "May" is also a verb, so it needs a capital mid-sentence or a word such as "in" before it. */
const MAY_PATTERN = /(?<=\S\s)May\b|\b(?:[Ii]n|[Dd]uring|[Ss]ince|[Ll]ast|[Tt]his)\s+may\b/g;
const MONTH_STEMS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const YEAR_PATTERN = /(?<![₹$\d,.])\b20\d{2}\b(?![,.]\d)/g;

/** Northern hemisphere seasons, plus the Indian monsoon. */
const SEASONS: { pattern: RegExp; months: number[] }[] = [
  { pattern: /\bspring\b/gi, months: [3, 4, 5] },
  { pattern: /\bsummer\b/gi, months: [6, 7, 8] },
  { pattern: /\bmonsoon\b/gi, months: [6, 7, 8, 9] },
  { pattern: /\bautumn\b|\b(?:in|during|last|this)\s+(?:the\s+)?fall\b/gi, months: [9, 10, 11] },
  { pattern: /\bwinter\b/gi, months: [12, 1, 2] },
];

function monthsNamedIn(text: string): number[] {
  const months = (text.match(MONTH_PATTERN) ?? []).map((name) => MONTH_STEMS.indexOf(name.slice(0, 3).toLowerCase()) + 1);
  return text.search(MAY_PATTERN) === -1 ? months : [...months, 5];
}

/** Separates "in July 2026" from the topic of a question. */
function splitPeriod(query: string): { period: Period | null; topic: string } {
  const seasons = SEASONS.filter(({ pattern }) => query.search(pattern) !== -1);
  const months = new Set([...monthsNamedIn(query), ...seasons.flatMap((season) => season.months)]);
  const years = new Set((query.match(YEAR_PATTERN) ?? []).map(Number));
  if (months.size === 0 && years.size === 0) return { period: null, topic: query };
  const topic = [MONTH_PATTERN, MAY_PATTERN, YEAR_PATTERN, ...seasons.map((season) => season.pattern)].reduce(
    (text, pattern) => text.replace(pattern, ' '),
    query,
  );
  return { period: { months, years }, topic };
}

/** Undated entries can still match a month they mention. */
function isInPeriod({ date, text }: Entry, { months, years }: Period): boolean {
  if (!date) return years.size === 0 && monthsNamedIn(text).some((month) => months.has(month));
  const matchesYear = years.size === 0 || years.has(Number(date.slice(0, 4)));
  const matchesMonth = months.size === 0 || months.has(Number(date.slice(5, 7)));
  return matchesYear && matchesMonth;
}

/** Term frequencies, dampened so repeating a word helps less each time. */
function weighTerms(text: string): Map<string, number> {
  const { terms, concepts } = analyseText(text);
  const weights = new Map<string, number>();
  const addAll = (items: string[], importance: number) => {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
    for (const [item, count] of counts) weights.set(item, (1 + Math.log(count)) * importance);
  };
  addAll(terms, 1);
  addAll(concepts.map((concept) => `concept:${concept}`), CONCEPT_WEIGHT);
  return weights;
}

function buildIndex(entries: Entry[]): SearchIndex {
  const postings = new Map<string, Posting[]>();
  entries.forEach((entry, position) => {
    for (const [term, weight] of weighTerms(entry.text)) {
      const list = postings.get(term);
      if (list) list.push({ position, weight });
      else postings.set(term, [{ position, weight }]);
    }
  });

  // Smoothed, so a word found in every entry still counts a little.
  const rarity = (matches: Posting[]) => Math.log((entries.length + 1) / (matches.length + 1)) + 1;
  const squaredLengths = new Float64Array(entries.length);
  for (const list of postings.values()) {
    const idf = rarity(list);
    for (const { position, weight } of list) {
      squaredLengths[position] = (squaredLengths[position] ?? 0) + (weight * idf) ** 2;
    }
  }

  /** Cosine similarity between the topic and every entry that shares a term with it. */
  const scoreTopic = (topic: string): Map<number, number> => {
    const dotProducts = new Map<number, number>();
    let querySquaredLength = 0;
    for (const [term, weight] of weighTerms(topic)) {
      const list = postings.get(term);
      if (!list) continue;
      const idf = rarity(list);
      querySquaredLength += (weight * idf) ** 2;
      for (const posting of list) {
        const product = weight * posting.weight * idf ** 2;
        dotProducts.set(posting.position, (dotProducts.get(posting.position) ?? 0) + product);
      }
    }
    return new Map(
      [...dotProducts].map(([position, dot]) => [
        position,
        dot / Math.sqrt(querySquaredLength * (squaredLengths[position] ?? 1)),
      ]),
    );
  };

  return {
    search(query, limit = 20) {
      const { period, topic } = splitPeriod(query);
      const scores = scoreTopic(topic);
      return entries
        .map((entry, position): SearchHit => {
          const score = scores.get(position) ?? 0;
          if (!period) return { entry, score };
          return { entry, score: isInPeriod(entry, period) ? score + PERIOD_SCORE : 0 };
        })
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    },
  };
}

const indexCache = new WeakMap<Entry[], SearchIndex>();

/**
 * TF-IDF index with cosine ranking. Built once per entries array, so treat the array as immutable.
 * Equal scores keep entry order. A month, season or year in the query limits results to that time.
 */
export function createSearchIndex(entries: Entry[]): SearchIndex {
  const cached = indexCache.get(entries);
  if (cached) return cached;
  const index = buildIndex(entries);
  indexCache.set(entries, index);
  return index;
}
