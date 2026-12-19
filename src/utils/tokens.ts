import type { Entry } from '../types';

const MAX_TRIMMED_CHARS = 280;
/** Room for the ID, date, and labels around each entry. */
const ENTRY_OVERHEAD = 35;

/** Deliberately high estimate: about 3 English characters per token, and 1 for other scripts. */
export function estimateTokens(text: string): number {
  const ascii = text.match(/[\x20-\x7e]/g)?.length ?? 0;
  return Math.ceil(ascii / 3 + (text.length - ascii));
}

const cost = (entry: Entry) => estimateTokens(entry.text) + ENTRY_OVERHEAD;

/**
 * Makes entries fit a token budget. Long notes are shortened first. If that is not enough,
 * entries are picked evenly across the year, always keeping the ones in mustKeep.
 */
export function fitEntries(entries: Entry[], budget: number | null, mustKeep: Set<string> = new Set()): Entry[] {
  const total = (items: Entry[]) => items.reduce((sum, entry) => sum + cost(entry), 0);
  if (budget === null || total(entries) <= budget) return entries;

  const short = entries.map((entry) => ({ ...entry, text: entry.text.slice(0, MAX_TRIMMED_CHARS) }));
  if (total(short) <= budget) return short;

  const kept = short.filter((entry) => mustKeep.has(entry.id));
  const others = short.filter((entry) => !mustKeep.has(entry.id));
  let room = budget - total(kept);
  const average = total(others) / Math.max(others.length, 1);
  const step = Math.max(1, (others.length * average) / Math.max(room, 1));
  const chosen = new Set(kept.map((entry) => entry.id));
  for (let position = 0; position < others.length; position += step) {
    const entry = others[Math.floor(position)];
    if (entry && cost(entry) <= room) {
      chosen.add(entry.id);
      room -= cost(entry);
    }
  }
  return short.filter((entry) => chosen.has(entry.id));
}
