import {
  LIFE_AREAS,
  type Confidence,
  type Dare,
  type Entry,
  type Evidence,
  type GardenState,
  type GardenView,
  type GardenZone,
  type Insight,
  type Keepsake,
  type LifeArea,
  type MoodTone,
  type PlanAction,
  type Tier,
} from '../types';
import { capConfidence } from './evidence';
import { analyseText, isTenderText } from './lexicon';

export const MAX_FIREFLIES = 8;
const MAX_KEEPSAKES = 2;
const MAX_KEEPSAKE_CHARS = 120;

const MOODS: Record<LifeArea, Record<MoodTone, string>> = {
  people: { quiet: 'Embers', strained: 'Flickering', steady: 'Steady Glow', bright: 'Crackling Warm' },
  mental: { quiet: 'Misty', strained: 'Stormy', steady: 'Rippling', bright: 'Mirror-Still' },
  physical: { quiet: 'Resting Soil', strained: 'Wilting', steady: 'Budding', bright: 'In Full Leaf' },
  money: { quiet: 'Bare', strained: 'Shedding', steady: 'Holding', bright: 'Growing' },
  work: { quiet: 'Closed Up', strained: 'Overheating', steady: 'Ticking Over', bright: 'Calm' },
  joy: { quiet: 'Still', strained: 'Tangled', steady: 'Swaying', bright: 'Swinging' },
  growth: { quiet: 'Unlit', strained: 'Dimming', steady: 'Glowing', bright: 'Shining' },
};

/** Money has its own good and bad words, which the general mood words miss. */
const MONEY_STRAIN = /\b(drop\w*|down from|overdue|shortfall|overspen\w*|debts?|owe[ds]?)\b/i;
const MONEY_LIFT = /\b(saved|savings|profit\w*|paid off|raise|grew)\b/i;
/** Something finished or reached. "Not finished" and "before finishing" do not count. */
const MILESTONE =
  /(?<!\b(?:not|never|before|without) )\b(finally|finished|completed|launched|shipped|graduated|promoted|won|award\w*|milestone|reached|became|(?:my|our) first)\b/i;

interface Reading {
  isStrained: boolean;
  isLifted: boolean;
  isMilestone: boolean;
  isTender: boolean;
}

/** Each entry is read once. Locking one entry makes a new object for that entry only. */
const readings = new WeakMap<Entry, Reading>();
function readEntry(entry: Entry): Reading {
  const known = readings.get(entry);
  if (known) return known;
  const { concepts } = analyseText(entry.text);
  const isMoney = entry.lifeArea === 'money';
  const reading: Reading = {
    isStrained: concepts.includes('strain') || (isMoney && MONEY_STRAIN.test(entry.text)),
    isLifted: concepts.includes('lift') || (isMoney && MONEY_LIFT.test(entry.text)),
    isMilestone: MILESTONE.test(entry.text),
    isTender: isTenderText(entry.text),
  };
  readings.set(entry, reading);
  return reading;
}

function toneOf(support: Entry[]): MoodTone {
  if (support.length === 0) return 'quiet';
  let balance = 0;
  for (const entry of support) {
    const { isStrained, isLifted } = readEntry(entry);
    balance += Number(isLifted) - Number(isStrained);
  }
  if (balance === 0) return 'steady';
  return balance > 0 ? 'bright' : 'strained';
}

const RANK: Record<Confidence, number> = { thin: 0, moderate: 1, strong: 2 };
const asEvidence = (entries: Entry[]): Evidence[] => entries.map(({ id, date, text }) => ({ entryId: id, date, quote: text }));

/** The best-supported insight speaks for the area. With no insight yet, it can never be rated strong. */
function zoneConfidence(insights: Insight[], support: Entry[]): Confidence {
  const best = insights.reduce<Confidence>((top, { confidence }) => (RANK[confidence] > RANK[top] ? confidence : top), 'thin');
  return capConfidence(insights.length > 0 ? best : 'moderate', asEvidence(support));
}

const raise = (tier: Tier, steps: number) => Math.min(3, tier + steps) as Tier;

const isGoodMoment = (text: string) => analyseText(text).concepts.includes('lift') || MILESTONE.test(text);

/** Open entries that record something good, quoted word for word. */
function findKeepsakes(support: Entry[]): Keepsake[] {
  return support
    .filter((entry) => {
      const { isStrained, isLifted, isMilestone } = readEntry(entry);
      return !entry.isPrivate && !isStrained && (isLifted || isMilestone);
    })
    .slice(0, MAX_KEEPSAKES)
    .map(({ id, date, text }) => {
      const sentence = text.split(/(?<=[.!?])\s/).find(isGoodMoment) ?? text;
      return { entryId: id, date, quote: sentence.length > MAX_KEEPSAKE_CHARS ? `${sentence.slice(0, MAX_KEEPSAKE_CHARS - 1)}…` : sentence };
    });
}

export const dareKey = ({ insightId, type, action }: PlanAction) => [insightId, type, action].join('|');

/** Joins plan actions to the life area of the insight behind them. */
export function buildDares(plan: PlanAction[], insights: Insight[], committed: string[]): Dare[] {
  const areaOf = new Map(insights.map((insight) => [insight.id, insight.lifeArea]));
  return plan.flatMap((action) => {
    const area = areaOf.get(action.insightId);
    const key = dareKey(action);
    return area ? [{ ...action, key, area, isCommitted: committed.includes(key) }] : [];
  });
}

export interface GardenInput {
  entries: Entry[];
  insights: Insight[];
  dares: Dare[];
  /** IDs of insights the user said ring true. */
  confirmed: string[];
}

/**
 * Works out how every landmark looks. The garden shows how clear the evidence is and which dares
 * the user keeps. It is never a score of their life, and a dare never changes the evidence tier.
 */
export function computeGardenState({ entries, insights, dares, confirmed }: GardenInput): GardenState {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const isTender = entries.some((entry) => readEntry(entry).isTender);

  const entriesIn = Object.fromEntries(LIFE_AREAS.map((area) => [area, [] as Entry[]])) as Record<LifeArea, Entry[]>;
  for (const entry of entries) entriesIn[entry.lifeArea].push(entry);

  const zones = LIFE_AREAS.map((area): GardenZone => {
    const own = entriesIn[area];
    const zoneInsights = insights.filter((insight) => insight.lifeArea === area);
    const zoneDares = dares.filter((dare) => dare.area === area);
    const tendedCount = zoneDares.filter((dare) => dare.isCommitted).length;

    // An entry supports an area if it is tagged with it, or if one of the area's insights quotes it.
    const supportSet = new Set(own);
    for (const { evidence } of zoneInsights) {
      for (const { entryId } of evidence) {
        const entry = byId.get(entryId);
        if (entry) supportSet.add(entry);
      }
    }
    const support = [...supportSet];

    const tone = toneOf(support);
    const confidence = zoneConfidence(zoneInsights, support);
    const isFoggy = support.length <= 1 || confidence === 'thin';
    const evidenceTier: Tier = isFoggy ? 1 : confidence === 'strong' && tone === 'bright' ? 3 : 2;
    const forecastTier = raise(evidenceTier, zoneDares.length);
    const shapedByUser = zoneInsights.filter(({ id, userNote }) => userNote !== null || confirmed.includes(id)).length;

    return {
      area,
      tier: raise(evidenceTier, tendedCount),
      evidenceTier,
      forecastTier,
      tone,
      moodLabel: MOODS[area][tone],
      forecastMoodLabel: MOODS[area][zoneDares.length === 0 ? tone : forecastTier === 3 ? 'bright' : 'steady'],
      confidence,
      isFoggy,
      hasHiddenPath: zoneInsights.some((insight) => insight.kind === 'blind_spot'),
      fireflyCount: Math.min(MAX_FIREFLIES, (support.length > 0 ? 1 : 0) + shapedByUser + tendedCount),
      keepsakes: isTender ? [] : findKeepsakes(support),
      entryCount: own.length,
      supportCount: support.length,
      insightCount: zoneInsights.length,
      lockedCount: own.filter((entry) => entry.isPrivate).length,
      dareCount: zoneDares.length,
      tendedCount,
      hasReshaped: zoneInsights.some((insight) => insight.userNote !== null),
    };
  });

  const jarCount = entries.filter((entry) => entry.isPrivate).length + insights.filter((insight) => insight.isPrivate).length;
  return { zones, jarCount, isTender };
}

/** The few things the 3D scene and the flat drawing need to know about a landmark. */
export interface ZoneLook {
  area: LifeArea;
  tier: Tier;
  moodLabel: string;
  isFoggy: boolean;
  isStrained: boolean;
  hasHiddenPath: boolean;
  fireflyCount: number;
  keepsakeCount: number;
}

/** In the forecast, mist and strain lift only where there is a dare to keep. Everything else stays as it was. */
export function lookOf(zone: GardenZone, view: GardenView): ZoneLook {
  const isForecast = view === 'ahead' && zone.dareCount > 0;
  return {
    area: zone.area,
    tier: view === 'ahead' ? zone.forecastTier : zone.tier,
    moodLabel: view === 'ahead' ? zone.forecastMoodLabel : zone.moodLabel,
    isFoggy: zone.isFoggy && !isForecast,
    isStrained: zone.tone === 'strained' && !isForecast,
    hasHiddenPath: zone.hasHiddenPath && !isForecast,
    fireflyCount: isForecast
      ? Math.min(MAX_FIREFLIES, zone.fireflyCount + zone.dareCount - zone.tendedCount)
      : zone.fireflyCount,
    keepsakeCount: zone.keepsakes.length,
  };
}
