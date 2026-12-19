import type { Confidence, Entry, Evidence, Insight } from '../types';
import type { EvidenceRef, InsightDraft } from '../services/schemas';

const MAX_QUOTE_CHARS = 240;
const MIN_MATCH_CHARS = 6;

/** Keeps letters, marks, and digits only, remembering where each came from. */
function normalise(text: string): { value: string; positions: number[] } {
  let value = '';
  const positions: number[] = [];
  let index = 0;
  for (const char of text) {
    if (/[\p{L}\p{M}\p{N}]/u.test(char)) {
      const lower = char.toLowerCase();
      value += lower;
      for (let unit = 0; unit < lower.length; unit += 1) positions.push(index);
    }
    index += char.length;
  }
  return { value, positions };
}

function clip(text: string): string {
  if (text.length <= MAX_QUOTE_CHARS) return text;
  const cut = text.slice(0, MAX_QUOTE_CHARS);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))}…`;
}

/**
 * Returns the user's own words for a quote the model suggested. Case and punctuation
 * differences are ignored. If the wording does not match, the entry itself is quoted.
 */
export function resolveQuote(suggested: string, entryText: string): string {
  const source = normalise(entryText);
  const target = normalise(suggested).value;
  const at = target.length >= MIN_MATCH_CHARS ? source.value.indexOf(target) : -1;
  const start = source.positions[at];
  const last = source.positions[at + target.length - 1];
  if (at === -1 || start === undefined || last === undefined) return clip(entryText);
  const lastLength = String.fromCodePoint(entryText.codePointAt(last) ?? 32).length;
  const trailing = entryText.slice(last + lastLength).match(/^[.!?%)"'’”]+/)?.[0] ?? '';
  return clip(entryText.slice(start, last + lastLength) + trailing);
}

/** Looks up each reference by entry ID. References to entries that do not exist are removed. */
export function resolveEvidence(refs: EvidenceRef[], entries: Entry[]): Evidence[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const resolved = new Map<string, Evidence>();
  for (const ref of refs) {
    const entry = byId.get(ref.entryId.trim().toUpperCase());
    if (entry && !resolved.has(entry.id)) {
      resolved.set(entry.id, { entryId: entry.id, date: entry.date, quote: resolveQuote(ref.quote, entry.text) });
    }
  }
  return [...resolved.values()];
}

const STRONG_ENTRIES = 3;
const countEntries = (evidence: Evidence[]) => new Set(evidence.map((item) => item.entryId)).size;

/** Whatever the model claims, one entry is only ever Thin, and Strong needs three. */
export function capConfidence(claimed: Confidence, evidence: Evidence[]): Confidence {
  const count = countEntries(evidence);
  if (count <= 1) return 'thin';
  return claimed === 'strong' && count < STRONG_ENTRIES ? 'moderate' : claimed;
}

/** An answer is Strong only if one point has three entries behind it and no point rests on a single entry. */
export function capAnswerConfidence(claimed: Confidence, points: { evidence: Evidence[] }[]): Confidence {
  const counts = points.map((point) => countEntries(point.evidence));
  const isSolid = Math.max(0, ...counts) >= STRONG_ENTRIES && Math.min(...counts) > 1;
  const capped = capConfidence(claimed, points.flatMap((point) => point.evidence));
  return capped === 'strong' && !isSolid ? 'moderate' : capped;
}

/** Turns model drafts into insights. A draft that cites no real entry is not shown. */
export function buildInsights(drafts: InsightDraft[], entries: Entry[]): Insight[] {
  return drafts
    .map((draft) => ({ draft, evidence: resolveEvidence(draft.evidence, entries) }))
    .filter(({ evidence }) => evidence.length > 0)
    .map(({ draft, evidence }, index) => ({
      id: `I${index + 1}`,
      kind: draft.kind,
      title: draft.title,
      finding: draft.finding,
      lifeArea: draft.lifeArea,
      confidence: capConfidence(draft.confidence, evidence),
      evidence,
      isPrivate: false,
      userNote: null,
    }));
}
