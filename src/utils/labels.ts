import type { ActionType, FallbackReason, InsightKind, LifeArea } from '../types';

export const AREA_LABEL: Record<LifeArea, string> = {
  people: 'People',
  work: 'Work',
  rest: 'Rest',
  money: 'Money',
  joy: 'Joy',
  growth: 'Growth',
};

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
};

export const countLabel = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
