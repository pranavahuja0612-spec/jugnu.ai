import { DEMO_ANSWERS, DEMO_REFLECTIONS } from '../data/demoResults';
import { identifySample } from '../data/samples';
import { LIFE_AREAS, type ActionType, type Entry, type Insight, type LifeArea, type Story } from '../types';
import { formatDate, monthKey } from '../utils/dates';
import { AREA_LABEL, countLabel } from '../utils/labels';
import { DRAIN_TERMS, LIFT_TERMS } from '../utils/lexicon';
import type { AnswerDraft, EvidenceRef, InsightDraft, PlanDraft, ReflectionDraft, ReshapeDraft } from './schemas';

/**
 * Works without Gemini. Samples use hand-written results. Anything else gets simple
 * counting and keyword matching over the user's real entries, so nothing is made up.
 */
const TURNING_TERMS = /\b(quit|left|joined|started|ended|moved|launched|finally|first|lost|new job|married|graduated)\b/i;
const TEAM_TERMS = /\b(team|we|our|sprint|retro)\b/i;
const STOP_WORDS = new Set(
  'about after again also been before could does from have into just like many more most much over should some than that their them then there these they this what when where which while will with would your year month months'.split(
    ' ',
  ),
);
const CURATED = [...DEMO_REFLECTIONS.rich.insights, ...DEMO_REFLECTIONS.thin.insights];

const refs = (entries: Entry[], limit = 4): EvidenceRef[] =>
  entries.slice(0, limit).map((entry) => ({ entryId: entry.id, quote: entry.text }));
const confidenceFor = (count: number) => (count >= 4 ? 'strong' : count >= 2 ? 'moderate' : 'thin');
const entryCount = (count: number) => countLabel(count, 'entry', 'entries');

function groupByArea(entries: Entry[]) {
  return LIFE_AREAS.map((area) => ({ area, items: entries.filter((entry) => entry.lifeArea === area) })).sort(
    (a, b) => b.items.length - a.items.length,
  );
}

function countedInsights(entries: Entry[]): InsightDraft[] {
  const total = entries.length;
  const groups = groupByArea(entries);
  const insights = groups
    .slice(0, 2)
    .filter(({ items }) => items.length >= 2)
    .map(
      ({ area, items }): InsightDraft => ({
        kind: 'pattern',
        title: `${AREA_LABEL[area]} keeps coming up`,
        finding: `${AREA_LABEL[area]} is the main theme in ${items.length} of ${entryCount(total)}.`,
        lifeArea: area,
        confidence: confidenceFor(items.length),
        evidence: refs(items),
      }),
    );
  const hard = entries.filter((entry) => DRAIN_TERMS.test(entry.text));
  if (hard.length > 0) {
    insights.push({
      kind: 'pattern',
      title: 'Some stretches read as heavy',
      finding: `Strain, delay, or loss comes up in ${hard.length} of ${entryCount(total)}.`,
      lifeArea: 'rest',
      confidence: confidenceFor(hard.length),
      evidence: refs(hard),
    });
  }
  for (const entry of entries.filter((item) => TURNING_TERMS.test(item.text)).slice(0, 2)) {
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
    { gap: 'What caused any of this. Demo mode only counts themes and keywords', wouldHelp: 'Connect Gemini for a full reading' },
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

function findMatches(question: string, entries: Entry[]): { topic: string; matches: Entry[] } {
  if (/drain|tired|hard|worst|stress|burn|struggl|difficult/i.test(question)) {
    return { topic: 'mentioning strain, delay, or loss', matches: entries.filter((entry) => DRAIN_TERMS.test(entry.text)) };
  }
  if (/lift|happ|best|joy|mood|energ|proud|enjoy/i.test(question)) {
    return { topic: 'with a lighter tone', matches: entries.filter((entry) => LIFT_TERMS.test(entry.text)) };
  }
  const words = (question.toLowerCase().match(/\p{L}{4,}/gu) ?? [])
    .filter((word) => !STOP_WORDS.has(word))
    .map((word) => word.replace(/(ing|ed|s)$/, ''));
  return {
    topic: 'with words from your question',
    matches: entries.filter((entry) => words.some((word) => entry.text.toLowerCase().includes(word))),
  };
}

export function demoAnswer(question: string, entries: Entry[]): AnswerDraft {
  const curated = DEMO_ANSWERS[question];
  if (curated && identifySample(entries) === 'rich') return curated;

  const { topic, matches } = findMatches(question, entries);
  if (matches.length === 0) {
    return {
      headline: 'Your entries don’t answer this yet.',
      confidence: 'thin',
      points: [],
      missing: ['No entry uses words close to your question. Name a person, project, or month, or add a note about it.'],
    };
  }
  const byMonth = new Map<string, Entry[]>();
  for (const entry of matches) {
    const month = monthKey(entry.date) ?? '';
    byMonth.set(month, [...(byMonth.get(month) ?? []), entry]);
  }
  return {
    headline: `I found ${matches.length} of ${entryCount(entries.length)} ${topic}.`,
    confidence: matches.length >= 4 ? 'moderate' : 'thin',
    points: [...byMonth]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 4)
      .map(([month, items]) => ({
        label: formatDate(month || null),
        detail: `${entryCount(items.length)} from this time.`,
        evidence: refs(items, 3),
      })),
    missing: ['This is a keyword match. It shows where to look, not why it happened.'],
  };
}

export function demoReshape(insight: Insight, note: string): ReshapeDraft {
  const firstSentence = note.trim().split(/(?<=[.!?])\s/)[0] ?? note;
  return {
    title: firstSentence.length > 80 ? `${firstSentence.slice(0, 77).trimEnd()}…` : firstSentence.replace(/\.$/, ''),
    finding: 'This now follows your account. The entries below don’t confirm it on their own yet.',
    confidence: insight.confidence === 'strong' ? 'moderate' : 'thin',
    evidence: insight.evidence.map(({ entryId, quote }) => ({ entryId, quote })),
  };
}

const PLAN_TYPE: Record<Insight['kind'], ActionType> = { pattern: 'protect', turning_point: 'protect', blind_spot: 'start' };
const PLAN_SUBJECT: Record<LifeArea, string> = {
  people: 'time with the people you wrote about',
  work: 'one weekly review of what is finished',
  rest: 'one full day off every week',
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
      const strained = insight.kind === 'pattern' && insight.evidence.some((item) => DRAIN_TERMS.test(item.quote));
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
