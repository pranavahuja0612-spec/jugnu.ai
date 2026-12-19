import { z } from 'zod/mini';
import { ACTION_TYPES, CONFIDENCE_LEVELS, INSIGHT_KINDS, LIFE_AREAS, QUARTERS } from '../types';

/** Stops Zod generating code at run time, which the site's security policy blocks. */
z.config({ jitless: true });

/** One schema per task. Each is sent to Gemini and then used to check what comes back. */
const evidenceRef = z.object({
  entryId: z.string().check(z.describe('ID of an existing entry, such as E4')),
  quote: z.string().check(z.describe('Short phrase copied exactly from that entry')),
});

const insightDraft = z.object({
  kind: z.enum(INSIGHT_KINDS),
  title: z.string().check(z.describe('Plain finding in under 10 words')),
  finding: z.string().check(z.describe('At most 2 short sentences, using only the cited entries')),
  lifeArea: z.enum(LIFE_AREAS),
  confidence: z.enum(CONFIDENCE_LEVELS),
  evidence: z.array(evidenceRef),
});

export const reflectionSchema = z.object({
  insights: z.array(insightDraft),
  admissions: z.array(
    z.object({
      gap: z.string().check(z.describe('What the entries cannot show')),
      wouldHelp: z.string().check(z.describe('What the person could add to settle it')),
    }),
  ),
});

export const answerSchema = z.object({
  headline: z.string().check(z.describe('Direct answer in one sentence')),
  confidence: z.enum(CONFIDENCE_LEVELS),
  points: z.array(z.object({ label: z.string(), detail: z.string(), evidence: z.array(evidenceRef) })),
  missing: z.array(z.string()).check(z.describe('What the entries do not say about this question')),
});

export const reshapeSchema = z.object({
  title: z.string(),
  finding: z.string(),
  confidence: z.enum(CONFIDENCE_LEVELS),
  evidence: z.array(evidenceRef),
});

export const planSchema = z.object({
  actions: z.array(
    z.object({
      type: z.enum(ACTION_TYPES),
      action: z.string().check(z.describe('One realistic action in under 12 words')),
      firstStep: z.string().check(z.describe('Something small enough to do this week')),
      quarter: z.enum(QUARTERS),
      insightId: z.string().check(z.describe('ID of the insight this responds to, such as I2')),
    }),
  ),
});

export const storySchema = z.object({
  title: z.string(),
  opening: z.string(),
  chapters: z.array(z.object({ insightId: z.string(), heading: z.string(), body: z.string() })),
  closing: z.string(),
});

export type EvidenceRef = z.infer<typeof evidenceRef>;
export type InsightDraft = z.infer<typeof insightDraft>;
export type ReflectionDraft = z.infer<typeof reflectionSchema>;
export type AnswerDraft = z.infer<typeof answerSchema>;
export type ReshapeDraft = z.infer<typeof reshapeSchema>;
export type PlanDraft = z.infer<typeof planSchema>;
