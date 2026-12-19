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

export const FALLBACK_MESSAGE: Record<FallbackReason, string> = {
  'not-connected': 'Connect Gemini for a live reading.',
  refused: 'Gemini refused the request. Try again, or use your own key.',
  'no-credit': 'This Gemini connection has no credit left. Use your own key for a live reading.',
  'rate-limit': 'Gemini is busy right now. Try again in a minute.',
  offline: 'Gemini could not be reached. Check the connection and try again.',
  'bad-response': 'Gemini sent back something unreadable. Try again.',
};

export const countLabel = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
