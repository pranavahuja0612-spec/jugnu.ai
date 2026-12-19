import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod/mini';
import { FREE_MODELS } from '../config';
import { loadSample } from '../data/samples';
import type { Entry } from '../types';
import { estimateTokens, fitEntries } from '../utils/contextBudget';
import { connectionFor, detectProvider, GROQ_ANSWER_TOKENS } from './connections';
import { reflectionPrompt, SYSTEM_PROMPT } from './prompts';
import { reflectionSchema } from './schemas';

const PADDING = 'x'.repeat(30);
const REQUEST = { system: 's', prompt: 'p', schema: {}, signal: new AbortController().signal };
const FREE_TIER_ALLOWLIST = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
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

describe('cancelling', () => {
  it.each([
    ['Gemini', `AIza${PADDING}`],
    ['Groq', `gsk_${PADDING}`],
    ['OpenRouter', `sk-or-${PADDING}`],
  ])('stops the %s network request when the signal aborts', async (_provider, key) => {
    let sent: AbortSignal | undefined;
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      const signal = init?.signal ?? (input as Request).signal;
      sent = signal;
      return new Promise<Response>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    });
    const cancel = new AbortController();
    const call = connectionFor(key).routes[0]?.generate({ ...REQUEST, signal: cancel.signal });
    const failed = expect(call).rejects.toThrow();
    await vi.waitFor(() => expect(sent).toBeDefined());
    expect(sent?.aborted).toBe(false);
    cancel.abort();
    await failed;
    expect(sent?.aborted).toBe(true);
  });
});

describe('Groq context budget', () => {
  const key = `gsk_${PADDING}`;

  it('sends a normal year whole', () => {
    const sample = loadSample('rich');
    expect(fitEntries(sample, connectionFor(key).entryTokenBudget)).toBe(sample);
  });

  it('keeps a giant year under the 8,000 token limit', () => {
    const giant = loadSample('rich').flatMap((entry) =>
      Array.from({ length: 100 }, (_, copy): Entry => ({ ...entry, id: `${entry.id}${copy}`, text: entry.text.repeat(8) })),
    );
    const prompt = SYSTEM_PROMPT + reflectionPrompt(fitEntries(giant, connectionFor(key).entryTokenBudget));
    const schema = JSON.stringify(z.toJSONSchema(reflectionSchema));
    expect(estimateTokens(prompt + schema) + GROQ_ANSWER_TOKENS).toBeLessThan(8_000);
  });
});
