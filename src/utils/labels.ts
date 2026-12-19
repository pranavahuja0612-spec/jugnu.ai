import type { ActionType, FallbackReason, InsightKind, LifeArea, Tier } from '../types';

export const AREA_LABEL: Record<LifeArea, string> = {
  people: 'People',
  mental: 'Mind',
  physical: 'Body',
  money: 'Money',
  work: 'Work',
  joy: 'Joy',
  growth: 'Growth',
};

/** What each area covers. Also sent to the model, so tags mean the same thing everywhere. */
export const AREA_DETAIL: Record<LifeArea, string> = {
  people: 'Relationships and connection',
  mental: 'Mental health and calm',
  physical: 'Physical health, sleep, and energy',
  money: 'Budgeting, cash flow, and stability',
  work: 'Work, craft, and focus',
  joy: 'Joy and play',
  growth: 'Growth and learning',
};

export const LANDMARK_NAME: Record<LifeArea, string> = {
  people: 'Central Campfire',
  mental: 'Moonlit Pond',
  physical: 'Terraced Greenhouse',
  money: 'Banyan Tree',
  work: 'Timber Workshop',
  joy: 'Garden Swing',
  growth: 'Lantern Trail',
};

export const TIER_LABEL: Record<Tier, string> = { 1: 'Dormant', 2: 'Sprouting', 3: 'Flourishing' };

export const KIND_LABEL: Record<InsightKind, { title: string; hint: string }> = {
  pattern: { title: 'Patterns', hint: 'What kept happening' },
  turning_point: { title: 'Turning points', hint: 'Where the year changed direction' },
  blind_spot: { title: 'Blind spots', hint: 'What may be worth a look' },
};

export const ACTION_LABEL: Record<ActionType, string> = { start: 'Start', stop: 'Stop', protect: 'Protect' };

/** Each message follows the provider's name. */
export const FALLBACK_MESSAGE: Record<FallbackReason, string> = {
  refused: 'did not accept the request.',
  'no-credit': 'says this key has no credit left.',
  'rate-limit': 'has reached its free limit for now. Try again in a minute.',
  'too-fast': 'is taking a short pause after many requests. Try again in a minute.',
  offline: 'could not be reached. Try again in a minute.',
  'bad-response': 'sent back something unreadable. Try again.',
  waiting: 'is still reading. Its live answer will replace this one.',
  kept: 'answered after you started working, so your version was kept.',
  stopped: 'was stopped because your entries changed.',
};

export const countLabel = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Kept here, not with the sample text, so naming a sample does not download it. */
export const SAMPLE_NAMES = { rich: 'Rich Year', thin: 'Thin Evidence' } as const;
export type SampleId = keyof typeof SAMPLE_NAMES;
