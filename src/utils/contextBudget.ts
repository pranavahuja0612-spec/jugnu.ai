import type { Entry } from '../types';

const MAX_TRIMMED_CHARS = 280;
/** Room for the ID, date, and labels around each entry. */
const ENTRY_OVERHEAD = 35;
/** Most of the budget that priority entries may use, so the rest of the year is still represented. */
const PRIORITY_SHARE = 0.7;

/** Deliberately high estimate: about 3 English characters per token, and 1 for other scripts. */
export function estimateTokens(text: string): number {
  const ascii = text.match(/[\x20-\x7e]/g)?.length ?? 0;
  return Math.ceil(ascii / 3 + (text.length - ascii));
}

const cost = (entry: Entry) => estimateTokens(entry.text) + ENTRY_OVERHEAD;
const totalCost = (entries: Entry[]) => entries.reduce((sum, entry) => sum + cost(entry), 0);

/**
 * Fits entries into a token budget before anything is sent to a model. Long notes are shortened
 * first. If that is not enough, priority entries (most important first) go in, then the space
 * left is filled evenly across the year. Entries keep their original order.
 */
export function fitEntries(entries: Entry[], budget: number, priorityIds: string[] = []): Entry[] {
  if (totalCost(entries) <= budget) return entries;
  const short = entries.map((entry) => ({ ...entry, text: entry.text.slice(0, MAX_TRIMMED_CHARS) }));
  if (totalCost(short) <= budget) return short;

  const chosen = new Set<string>();
  let used = 0;
  const addWithin = (entry: Entry | undefined, limit: number) => {
    if (!entry || chosen.has(entry.id) || used + cost(entry) > limit) return;
    chosen.add(entry.id);
    used += cost(entry);
  };

  const byId = new Map(short.map((entry) => [entry.id, entry]));
  for (const id of priorityIds) addWithin(byId.get(id), budget * PRIORITY_SHARE);

  const others = short.filter((entry) => !chosen.has(entry.id));
  const step = Math.max(1, totalCost(others) / Math.max(budget - used, 1));
  for (let position = 0; position < others.length; position += step) addWithin(others[Math.floor(position)], budget);
  return short.filter((entry) => chosen.has(entry.id));
}
