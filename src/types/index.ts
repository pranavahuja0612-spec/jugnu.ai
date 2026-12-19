export const LIFE_AREAS = ['people', 'work', 'rest', 'money', 'joy', 'growth'] as const;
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
  | 'kept';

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
