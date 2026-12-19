import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { FREE_MODELS } from '../config';
import { loadSample } from '../data/samples';
import type { Entry } from '../types';
import { estimateTokens, fitEntries } from '../utils/tokens';
import { connectionFor, detectProvider } from './connections';
import { reflectionPrompt, SYSTEM_PROMPT } from './prompts';
import { reflectionSchema } from './schemas';

const PADDING = 'x'.repeat(30);
const REQUEST = { system: 's', prompt: 'p', schema: {} };
const FREE_TIER_ALLOWLIST = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'z-ai/glm-5.3:free',
  'openrouter/free',
];

afterEach(() => vi.unstubAllGlobals());

describe('free models', () => {
  it('only lists free-tier models', () => {
    expect(Object.values(FREE_MODELS).flat()).toEqual(FREE_TIER_ALLOWLIST);
  });
});

describe('detectProvider', () => {
  it.each([
    [`AIza${PADDING}`, 'Gemini'],
    [`AQ.${PADDING}`, 'Gemini'],
    [`gsk_${PADDING}`, 'Groq'],
    [`sk-or-v1-${PADDING}`, 'OpenRouter'],
    [`sk-${PADDING}`, null],
    ['gsk_short', null],
    ['', null],
  ])('reads %s as %s', (key, provider) => {
    expect(detectProvider(key)).toBe(provider);
  });

  it('uses hosted Gemini when there is no usable key', () => {
    expect(connectionFor('nonsense')).toBe(connectionFor());
    expect(connectionFor().provider).toBe('Gemini');
  });
});

describe('OpenAI-compatible providers', () => {
  it.each([
    [`gsk_${PADDING}`, 'https://api.groq.com/openai/v1/chat/completions', 'openai/gpt-oss-120b'],
    [`sk-or-${PADDING}`, 'https://openrouter.ai/api/v1/chat/completions', 'z-ai/glm-5.3:free'],
  ])('sends %s to the right place', async (key, url, model) => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ choices: [{ message: { content: '{}' } }] }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await connectionFor(key).routes[0]?.generate(REQUEST)).toBe('{}');
    expect(fetchMock.mock.calls[0]?.[0]).toBe(url);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({ model });
  });

  it('passes on the status and requested wait when rate limited', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 429, headers: { 'retry-after': '3' } })));
    const call = connectionFor(`gsk_${PADDING}`).routes[0]?.generate(REQUEST);
    await expect(call).rejects.toMatchObject({ status: 429, retryAfterMs: 3000 });
  });
});

describe('fitEntries', () => {
  const [example] = loadSample('rich');
  const many = Array.from({ length: 300 }, (_, index): Entry => ({
    id: `E${index + 1}`,
    date: '2026-01-01',
    text: 'A long note about the week. '.repeat(40),
    source: example?.source ?? 'notes',
    lifeArea: 'work',
    isPrivate: false,
  }));

  it('leaves entries alone when they fit or there is no limit', () => {
    expect(fitEntries(many, null)).toBe(many);
    const sample = loadSample('rich');
    expect(fitEntries(sample, connectionFor(`gsk_${PADDING}`).entryTokenBudget)).toBe(sample);
  });

  it('keeps a giant year under Groq’s 8,000 token limit, spread out, with cited entries', () => {
    const fitted = fitEntries(many, connectionFor(`gsk_${PADDING}`).entryTokenBudget, new Set(['E299']));
    const prompt = SYSTEM_PROMPT + reflectionPrompt(fitted) + JSON.stringify(z.toJSONSchema(reflectionSchema));
    const reservedForAnswer = 2_800;
    expect(estimateTokens(prompt) + reservedForAnswer).toBeLessThan(8_000);
    expect(fitted.length).toBeGreaterThan(10);
    expect(fitted.map((entry) => entry.id)).toContain('E299');
    expect(Number(fitted.at(-2)?.id.slice(1))).toBeGreaterThan(200);
  });
});
