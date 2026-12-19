import { DEMO_ANSWERS, DEMO_REFLECTIONS, STARTER_QUESTIONS } from '../data/demoResults';
import { identifySample } from '../data/samples';
import { LIFE_AREAS, type ActionType, type Entry, type Insight, type LifeArea, type Story } from '../types';
import { formatDate, monthKey } from '../utils/dates';
import { AREA_LABEL, countLabel } from '../utils/labels';
import { analyseText, isStopWord, splitWords, stemWord, type Concept } from '../utils/lexicon';
import { createSearchIndex } from '../utils/semanticSearch';
import type { AnswerDraft, EvidenceRef, InsightDraft, PlanDraft, ReflectionDraft, ReshapeDraft } from './schemas';

const BLIND_SPOT_QUESTION = STARTER_QUESTIONS[2];

/**
 * Works without a live model. Samples use hand-written results. Anything else gets counting and
 * TF-IDF search over the user's real entries, so nothing is made up.
 */
const TEAM_TERMS = /\b(team|we|our|sprint|retro)\b/i;
/** Hits scoring below this share of the best hit are too weak to show. */
const MIN_RELATIVE_SCORE = 0.35;
/** One shared word is a coincidence, so an entry needs this many to back up the user's account. */
const MIN_SHARED_WORDS = 2;
const CONCEPT_QUERY = { strain: 'exhausted stress late', lift: 'laughed proud calm', change: 'quit started moved' };
/** Ideas with their own findings, so their words are not themes as well. */
const MOOD_CONCEPTS = new Set<Concept>(['strain', 'lift', 'change']);
/** Common diary words that say little as a theme. */
const GENERIC_WORDS = new Set(
  (
    'well better last next first second long short little lots today tomorrow yesterday morning evening night days hours work felt feel take ' +
    'took came come want need think know talk told write almost never always around until three four five half full monday tuesday ' +
    'wednesday thursday friday saturday sunday weekend another other'
  ).split(' '),
);
const CURATED = [...DEMO_REFLECTIONS.rich.insights, ...DEMO_REFLECTIONS.thin.insights];

const refs = (entries: Entry[], limit = 4): EvidenceRef[] =>
  entries.slice(0, limit).map((entry) => ({ entryId: entry.id, quote: entry.text }));
const confidenceFor = (count: number) => (count >= 3 ? 'strong' : count >= 2 ? 'moderate' : 'thin');
const entryCount = (count: number) => countLabel(count, 'entry', 'entries');

function groupByArea(entries: Entry[]) {
  return LIFE_AREAS.map((area) => ({ area, items: entries.filter((entry) => entry.lifeArea === area) })).sort(
    (a, b) => b.items.length - a.items.length,
  );
}

interface Theme {
  label: string;
  items: Set<Entry>;
}

/** Figures such as "hours worked: 168" repeat their label on every row, so labels are not themes. */
const FIGURE_LABEL = /[\p{L}\p{M} ]+:\s*\d[\d.,]*/gu;

function isThemeWord(word: string): boolean {
  if (!/^[\p{L}\p{M}]{4,}$/u.test(word) || /(?:ing|ed|ly)$/.test(word)) return false;
  if (isStopWord(word) || GENERIC_WORDS.has(word)) return false;
  return !analyseText(word).concepts.some((concept) => MOOD_CONCEPTS.has(concept));
}

/** Up to two recurring words, ranked by TF-IDF weight, that point to mostly different entries. */
function findThemes(entries: Entry[]): Theme[] {
  const themes = new Map<string, Theme>();
  for (const entry of entries) {
    for (const word of new Set(splitWords(entry.text.replace(FIGURE_LABEL, ' ')).filter(isThemeWord))) {
      const stem = stemWord(word);
      const theme = themes.get(stem) ?? { label: word.charAt(0).toUpperCase() + word.slice(1), items: new Set<Entry>() };
      theme.items.add(entry);
      themes.set(stem, theme);
    }
  }
  const weight = ({ items }: Theme) => items.size * Math.log((entries.length + 1) / items.size);
  const [first, ...others] = [...themes.values()].filter(({ items }) => items.size >= 2).sort((a, b) => weight(b) - weight(a));
  if (!first) return [];
  const second = others.find(({ items }) => [...items].filter((entry) => first.items.has(entry)).length * 2 <= items.size);
  return second ? [first, second] : [first];
}

function recurringInsight(subject: string, finding: string, area: LifeArea, items: Entry[]): InsightDraft {
  return {
    kind: 'pattern',
    title: `${subject} ${items.length >= 3 ? 'keeps coming up' : 'comes up more than once'}`,
    finding,
    lifeArea: area,
    confidence: confidenceFor(items.length),
    evidence: refs(items),
  };
}

function themeInsights(entries: Entry[]): InsightDraft[] {
  const total = entryCount(entries.length);
  const words = findThemes(entries).map(({ label, items }) => {
    const area = groupByArea([...items])[0]?.area ?? 'growth';
    return recurringInsight(`“${label}”`, `It appears in ${items.size} of ${total}.`, area, [...items]);
  });
  const areas = groupByArea(entries)
    .filter(({ items }) => items.length >= 2)
    .map(({ area, items }) =>
      recurringInsight(AREA_LABEL[area], `${AREA_LABEL[area]} is the main theme in ${items.length} of ${total}.`, area, items),
    );
  return [...words, ...areas].slice(0, 2);
}

function countedInsights(entries: Entry[]): InsightDraft[] {
  const total = entries.length;
  const index = createSearchIndex(entries);
  const related = (concept: keyof typeof CONCEPT_QUERY) =>
    index.search(CONCEPT_QUERY[concept], total).map((hit) => hit.entry);
  const groups = groupByArea(entries);
  const insights = themeInsights(entries);
  const heavy = related('strain');
  if (heavy.length > 0) {
    insights.push({
      kind: 'pattern',
      title: heavy.length === 1 ? 'One entry reads as heavy' : 'Some stretches read as heavy',
      finding: `Wording close to strain, delay, or loss comes up in ${heavy.length} of ${entryCount(total)}.`,
      lifeArea: 'mental',
      confidence: confidenceFor(heavy.length),
      evidence: refs(heavy),
    });
  }
  const light = related('lift');
  if (light.length > 0) {
    insights.push({
      kind: 'pattern',
      title: light.length === 1 ? 'One entry reads as lighter' : 'Some moments read as lighter',
      finding: `Wording close to joy, calm, or pride comes up in ${light.length} of ${entryCount(total)}.`,
      lifeArea: 'joy',
      confidence: confidenceFor(light.length),
      evidence: refs(light),
    });
  }
  for (const entry of related('change').slice(0, 2)) {
    insights.push({
      kind: 'turning_point',
      title: `${entry.date ? formatDate(entry.date) : 'One undated entry'} may mark a change`,
      finding: 'The wording suggests a start or an ending. One entry cannot show what changed afterwards.',
      lifeArea: entry.lifeArea,
      confidence: 'thin',
      evidence: refs([entry]),
    });
  }
  const quietest = groups.filter(({ items }) => items.length > 0).at(-1);
  if (quietest && total >= 4 && quietest.area !== groups[0]?.area) {
    insights.push({
      kind: 'blind_spot',
      title: `${AREA_LABEL[quietest.area]} gets little space`,
      finding: `It is the main theme in ${quietest.items.length} of ${entryCount(total)}. It may have been quiet, or just not written down.`,
      lifeArea: quietest.area,
      confidence: 'thin',
      evidence: refs(quietest.items, 2),
    });
  }
  return insights;
}

function countedAdmissions(entries: Entry[]): ReflectionDraft['admissions'] {
  const total = entries.length;
  const months = new Set(entries.map((entry) => monthKey(entry.date)).filter(Boolean)).size;
  const undated = entries.filter((entry) => !entry.date).length;
  const admissions = [
    {
      gap: 'What caused any of this. Demo mode finds related entries by word similarity and does not explain why',
      wouldHelp: 'A live AI reading',
    },
  ];
  if (total < 8) {
    admissions.push({ gap: `A whole year, from only ${entryCount(total)}`, wouldHelp: 'One line for each month you remember' });
  }
  if (months < 12) {
    admissions.push({ gap: `The full calendar. Dated entries cover ${months} of 12 months`, wouldHelp: 'A calendar export to fill the gaps' });
  }
  if (undated > 0) admissions.push({ gap: `When ${entryCount(undated)} happened`, wouldHelp: 'Start each note with a date' });
  return admissions;
}

export function demoReflection(entries: Entry[]): ReflectionDraft {
  const sample = identifySample(entries);
  return sample ? DEMO_REFLECTIONS[sample] : { insights: countedInsights(entries), admissions: countedAdmissions(entries) };
}

/** Entries close to the question, best first, without the weak tail. */
function findRelated(question: string, entries: Entry[]) {
  const hits = createSearchIndex(entries).search(question, entries.length);
  const cutoff = (hits[0]?.score ?? 0) * MIN_RELATIVE_SCORE;
  return hits.filter((hit) => hit.score >= cutoff);
}

/** "What am I not seeing?" has no topic to search for, so it is answered from the reflection. */
function blindSpotAnswer(entries: Entry[]): AnswerDraft {
  const { insights, admissions } = demoReflection(entries);
  const blindSpots = insights.filter((insight) => insight.kind === 'blind_spot');
  return {
    headline: blindSpots[0]?.title ?? 'There isn’t enough here to point to a blind spot.',
    confidence: 'thin',
    points: blindSpots.map(({ title, finding, evidence }) => ({ label: title, detail: finding, evidence })),
    missing: admissions.map((admission) => admission.gap),
  };
}

export function demoAnswer(question: string, entries: Entry[]): AnswerDraft {
  const curated = DEMO_ANSWERS[question];
  if (curated && identifySample(entries) === 'rich') return curated;

  if (question === BLIND_SPOT_QUESTION) return blindSpotAnswer(entries);

  const hits = findRelated(question, entries);
  if (hits.length === 0) {
    return {
      headline: 'Your entries don’t answer this yet.',
      confidence: 'thin',
      points: [],
      missing: ['No entry comes close to the words or dates in your question. Name a person, project, or month, or add a note about it.'],
    };
  }
  const byMonth = new Map<string, { items: Entry[]; relevance: number }>();
  for (const { entry, score } of hits) {
    const month = monthKey(entry.date) ?? '';
    const group = byMonth.get(month) ?? { items: [], relevance: 0 };
    group.items.push(entry);
    group.relevance += score;
    byMonth.set(month, group);
  }
  return {
    headline: `${hits.length} of ${entryCount(entries.length)} ${hits.length === 1 ? 'looks' : 'look'} related to your question.`,
    // Similar words show where to look, not an answer, so this never claims to be strong.
    confidence: hits.length >= 2 ? 'moderate' : 'thin',
    points: [...byMonth]
      .sort((a, b) => b[1].relevance - a[1].relevance)
      .slice(0, 4)
      .map(([month, { items }]) => ({
        label: formatDate(month || null),
        detail: `${countLabel(items.length, 'related entry', 'related entries')} from this time.`,
        evidence: refs(items, 3),
      })),
    missing: ['Demo mode finds related entries by word similarity. It shows where to look, not why it happened.'],
  };
}

/** Follows the user's account, and looks for open entries whose wording backs it up. */
export function demoReshape(insight: Insight, note: string, entries: Entry[] = []): ReshapeDraft {
  const firstSentence = note.trim().split(/(?<=[.!?])\s/)[0] ?? note;
  const cited = new Set(insight.evidence.map((item) => item.entryId));
  const noteWords = new Set(analyseText(note).terms);
  const sharedWords = (entry: Entry) => new Set(analyseText(entry.text).terms.filter((term) => noteWords.has(term))).size;
  const backing = findRelated(note, entries)
    .map((hit) => hit.entry)
    .filter((entry) => !entry.isPrivate && !cited.has(entry.id) && sharedWords(entry) >= MIN_SHARED_WORDS)
    .slice(0, 2);
  return {
    title: firstSentence.length > 80 ? `${firstSentence.slice(0, 77).trimEnd()}…` : firstSentence.replace(/\.$/, ''),
    finding:
      backing.length > 0
        ? `This now follows your account. ${countLabel(backing.length, 'more entry uses', 'more entries use')} similar words.`
        : 'This now follows your account. The entries below don’t confirm it on their own yet.',
    confidence: insight.confidence === 'strong' || backing.length > 0 ? 'moderate' : 'thin',
    evidence: [...insight.evidence.map(({ entryId, quote }) => ({ entryId, quote })), ...refs(backing)],
  };
}

const PLAN_TYPE: Record<Insight['kind'], ActionType> = { pattern: 'protect', turning_point: 'protect', blind_spot: 'start' };
const PLAN_SUBJECT: Record<LifeArea, string> = {
  people: 'time with the people you wrote about',
  work: 'one weekly review of what is finished',
  mental: 'ten quiet minutes at the end of each day',
  physical: 'one full day off every week',
  money: 'a 15-minute money check each month',
  joy: 'one thing each month just for fun',
  growth: 'one monthly note about what you want',
};
const QUARTER_ORDER = ['Q1', 'Q1', 'Q2', 'Q2', 'Q3', 'Q4'] as const;

export function demoPlan(insights: Insight[]): PlanDraft {
  return {
    actions: insights.slice(0, 8).map((insight, index) => {
      const insightId = insight.id;
      if (insight.userNote) {
        return {
          type: 'start',
          action: `Act on your version: ${insight.title}`,
          firstStep: 'Log one line a week about this for a month to see if it holds.',
          quarter: 'Q1',
          insightId,
        };
      }
      const curated = CURATED.find((item) => item.title === insight.title);
      if (curated) return { ...curated.plan, insightId };
      const strained = insight.kind === 'pattern' && insight.evidence.some((item) => analyseText(item.quote).concepts.includes('strain'));
      const type = strained ? 'stop' : PLAN_TYPE[insight.kind];
      return {
        type,
        action: strained
          ? 'Stop one commitment that kept causing strain'
          : `${type === 'start' ? 'Start' : 'Protect'} ${PLAN_SUBJECT[insight.lifeArea]}`,
        firstStep: 'Put 15 minutes in your calendar this week to decide how.',
        quarter: QUARTER_ORDER[index % QUARTER_ORDER.length] ?? 'Q4',
        insightId,
      };
    }),
  };
}

export function demoStory(insights: Insight[], openEntries: Entry[]): Story {
  const isTeam = openEntries.some((entry) => TEAM_TERMS.test(`${entry.source.replace(/\W/g, ' ')} ${entry.text}`));
  const [who, whose] = isTeam ? ['We', 'our'] : ['I', 'my'];
  return {
    title: isTeam ? 'Our Year, in Honest Light' : 'My Year, in Honest Light',
    opening: `${who} went back through ${entryCount(openEntries.length)} from ${whose} year. This is what they show, and no more than that.`,
    chapters: insights.slice(0, 6).map((insight) => {
      const curated = CURATED.find((item) => item.title === insight.title);
      return {
        insightId: insight.id,
        heading: insight.userNote ? 'A second look' : (curated?.storyHeading ?? insight.title),
        body: insight.userNote ?? curated?.story ?? insight.finding,
      };
    }),
    closing: isTeam
      ? 'Next year, we want to write down more of the why.'
      : 'Next year, I want to notice these things while they are happening.',
  };
}
