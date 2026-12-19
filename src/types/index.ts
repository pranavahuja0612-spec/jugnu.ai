/** The seven parts of life. Each has one landmark in the Night Garden. */
export const LIFE_AREAS = ['people', 'mental', 'physical', 'money', 'work', 'joy', 'growth'] as const;
export type LifeArea = (typeof LIFE_AREAS)[number];

export const CONFIDENCE_LEVELS = ['thin', 'moderate', 'strong'] as const;
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

export const INSIGHT_KINDS = ['pattern', 'turning_point', 'blind_spot'] as const;
export type InsightKind = (typeof INSIGHT_KINDS)[number];

export const ACTION_TYPES = ['start', 'stop', 'protect'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;
export type Quarter = (typeof QUARTERS)[number];

/** One dated (or undated) item from the user's year. */
export interface Entry {
  id: string;
  /** ISO-like date: 2026-03-14, 2026-03, or null when the source had none. */
  date: string | null;
  text: string;
  source: string;
  lifeArea: LifeArea;
  isPrivate: boolean;
}

/** A quote copied from an entry by code, never written by the model. */
export interface Evidence {
  entryId: string;
  date: string | null;
  quote: string;
}

export interface Insight {
  id: string;
  kind: InsightKind;
  title: string;
  finding: string;
  lifeArea: LifeArea;
  confidence: Confidence;
  evidence: Evidence[];
  isPrivate: boolean;
  /** Set when the user challenged this insight. */
  userNote: string | null;
  /** A reshaped insight stays out of the Story until the user ticks "OK to share". */
  isNoteShared?: boolean;
}

export interface Admission {
  gap: string;
  wouldHelp: string;
}

export interface AnswerPoint {
  label: string;
  detail: string;
  evidence: Evidence[];
}

export interface Answer {
  question: string;
  headline: string;
  confidence: Confidence;
  points: AnswerPoint[];
  missing: string[];
}

export interface PlanAction {
  type: ActionType;
  action: string;
  firstStep: string;
  quarter: Quarter;
  insightId: string;
}

/** A plan action the user can commit to. Keeping it makes its landmark bloom. */
export interface Dare extends PlanAction {
  key: string;
  area: LifeArea;
  isCommitted: boolean;
}

/** 1 is dormant, 2 is sprouting, 3 is flourishing. */
export type Tier = 1 | 2 | 3;

/** How the supporting entries read overall. */
export type MoodTone = 'quiet' | 'strained' | 'steady' | 'bright';

/** A good moment in the user's own words. */
export interface Keepsake {
  entryId: string;
  date: string | null;
  quote: string;
}

/** Everything one landmark shows. Worked out by code from the entries, insights, and kept dares. */
export interface GardenZone {
  area: LifeArea;
  /** What the garden shows now: the evidence tier, plus any dares the user has committed to. */
  tier: Tier;
  /** What the past year supports on its own. Dares never change it. */
  evidenceTier: Tier;
  /** Where the landmark would be if every dare here were kept. */
  forecastTier: Tier;
  tone: MoodTone;
  moodLabel: string;
  forecastMoodLabel: string;
  confidence: Confidence;
  isFoggy: boolean;
  hasHiddenPath: boolean;
  fireflyCount: number;
  keepsakes: Keepsake[];
  entryCount: number;
  supportCount: number;
  insightCount: number;
  lockedCount: number;
  dareCount: number;
  tendedCount: number;
  hasReshaped: boolean;
}

export interface GardenState {
  /** One zone per life area, in LIFE_AREAS order. */
  zones: GardenZone[];
  /** Locked entries and locked insights, kept in the Secret Jar. */
  jarCount: number;
  /** True when an entry mentions grief, loss, or crisis. Nothing is celebrated then. */
  isTender: boolean;
}

/** What the garden is showing: the year's evidence, or where the dares could lead. */
export type GardenView = 'year' | 'ahead';
export type GardenFocus = LifeArea | 'jar' | null;

export interface StoryChapter {
  insightId: string;
  heading: string;
  body: string;
}

export interface Story {
  title: string;
  opening: string;
  chapters: StoryChapter[];
  closing: string;
}

export type FallbackReason =
  | 'refused'
  | 'no-credit'
  | 'rate-limit'
  | 'too-fast'
  | 'offline'
  | 'bad-response'
  /** Shown while the live answer is still on its way. */
  | 'waiting'
  /** The live answer arrived after the user had started working with the demo result. */
  | 'kept'
  /** The entries changed before the live answer arrived, so it was cancelled. */
  | 'stopped';

export type ProviderName = 'Gemini' | 'Groq' | 'OpenRouter';

/** Where a result came from, so the screen can always say so. */
export interface Provenance {
  source: 'live' | 'demo';
  provider: ProviderName;
  /** The model that answered, or null for a demo result. */
  model: string | null;
  cached: boolean;
  reason: FallbackReason | null;
}
