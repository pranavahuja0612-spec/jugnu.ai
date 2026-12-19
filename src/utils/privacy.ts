import type { Entry, Insight, Story } from '../types';
import { SENSITIVE_TERMS } from './lexicon';

const PHRASE_WORDS = 4;

export interface PrivacyView {
  shareableInsights: Insight[];
  shareableEntryCount: number;
  /** Entries that must never appear in shared text. */
  blockedEntries: Entry[];
  openEntries: Entry[];
  /** True when text gives away something private. */
  leaks: (text: string) => boolean;
  excludedEntries: number;
  excludedInsights: number;
  excludedTotal: number;
}

const toWords = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

function phrases(text: string): string[] {
  const words = toWords(text);
  return words.slice(PHRASE_WORDS - 1).map((_, index) => words.slice(index, index + PHRASE_WORDS).join(' '));
}

/** Capitalised words in the middle of a sentence, which are usually names. */
const findNames = (text: string) =>
  [...text.matchAll(/[\p{Ll},]\s+(\p{Lu}\p{L}{3,})/gu)].map((match) => (match[1] ?? '').toLowerCase());

/** Amounts, sensitive words, and names that could identify a private entry. */
function markers(text: string): string[] {
  const amounts = (text.match(/\d[\d,.]*\d/g) ?? []).map((n) => n.replace(/[,.]/g, '')).filter((n) => n.length >= 4);
  const sensitive = text.match(SENSITIVE_TERMS) ?? [];
  return [...amounts, ...sensitive.map((word) => word.toLowerCase()), ...findNames(text)];
}

/** True while the user's own note on an insight has not been cleared for sharing. */
export const holdsNote = (insight: Insight) => insight.userNote !== null && !insight.isNoteShared;

/** Builds a check that spots private wording which appears nowhere in the open entries. */
export function createLeakCheck(blocked: { text: string }[], open: Entry[]): (text: string) => boolean {
  const openText = open.map((entry) => entry.text).join('\n');
  const openPhrases = new Set(open.flatMap((entry) => phrases(entry.text)));
  const openMarkers = new Set([...markers(openText), ...toWords(openText)]);
  const privatePhrases = new Set(blocked.flatMap((entry) => phrases(entry.text)).filter((p) => !openPhrases.has(p)));
  const privateMarkers = blocked.flatMap((entry) => markers(entry.text)).filter((m) => !openMarkers.has(m));

  return (text) => {
    const flat = ` ${toWords(text.replace(/(\d)[,.](?=\d)/g, '$1')).join(' ')} `;
    return (
      phrases(text).some((phrase) => privatePhrases.has(phrase)) ||
      privateMarkers.some((marker) => flat.includes(` ${toWords(marker).join(' ')} `))
    );
  };
}

/**
 * Decides what may be shared. Runs before anything is sent to the story request.
 * Blocked: locked entries, entries behind a locked insight, and any insight that uses either.
 */
export function getPrivacyView(entries: Entry[], insights: Insight[]): PrivacyView {
  const blockedIds = new Set(entries.filter((entry) => entry.isPrivate).map((entry) => entry.id));
  const excludedEntries = blockedIds.size;
  for (const insight of insights) {
    if (insight.isPrivate) insight.evidence.forEach((item) => blockedIds.add(item.entryId));
  }
  const blockedEntries = entries.filter((entry) => blockedIds.has(entry.id));
  const openEntries = entries.filter((entry) => !blockedIds.has(entry.id));
  // Locking "Meera and Papa..." makes those names private everywhere, not just on that card.
  const lockedTitles = new Set(insights.filter((insight) => insight.isPrivate).flatMap((insight) => toWords(insight.title)));
  const lockedNames = new Set(blockedEntries.flatMap((entry) => findNames(entry.text)).filter((name) => lockedTitles.has(name)));
  // Words that only appear in a note the user has not cleared are as private as a locked entry.
  const heldNotes = insights.filter(holdsNote).map((insight) => ({ text: insight.userNote ?? '' }));
  // Built on first use, so toggling locks on a large year stays quick before any insights exist.
  let leakCheck: ((text: string) => boolean) | null = null;
  const echoesEntry = (text: string) => (leakCheck ??= createLeakCheck([...blockedEntries, ...heldNotes], openEntries))(text);
  const leaks = (text: string) => echoesEntry(text) || toWords(text).some((word) => lockedNames.has(word));
  const shareableInsights = insights.filter(
    (insight) =>
      !insight.isPrivate &&
      !holdsNote(insight) &&
      !insight.evidence.some((item) => blockedIds.has(item.entryId)) &&
      !leaks([insight.title, insight.finding, insight.userNote ?? '', ...insight.evidence.map((item) => item.quote)].join('. ')),
  );
  const excludedInsights = insights.length - shareableInsights.length;
  return {
    shareableInsights,
    shareableEntryCount: openEntries.length,
    blockedEntries,
    openEntries,
    leaks,
    excludedEntries,
    excludedInsights,
    excludedTotal: excludedEntries + excludedInsights,
  };
}

/** Last line of defence: removes text that echoes a private entry, or where Jugnu speaks instead of the user. */
export function scrubStory(story: Story, view: PrivacyView): Story {
  const { leaks } = view;
  const allowedIds = new Set(view.shareableInsights.map((insight) => insight.id));
  const safe = (text: string, replacement: string) => (leaks(text) || /\bJugnu\b/i.test(text) ? replacement : text);
  return {
    title: safe(story.title, 'A Year in Honest Light'),
    opening: safe(story.opening, ''),
    chapters: story.chapters.filter(
      (chapter) => allowedIds.has(chapter.insightId) && !leaks(`${chapter.heading}. ${chapter.body}`),
    ),
    closing: safe(story.closing, ''),
  };
}
