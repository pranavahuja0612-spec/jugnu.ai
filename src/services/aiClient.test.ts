import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAiClient, type AiTask, type Generate } from './aiClient';
import type { Connection } from './connections';

const task: AiTask<{ headline: string }> = {
  name: 'answer',
  system: 'Be kind.',
  prompt: 'Which months drained me most, and why?',
  schema: z.object({ headline: z.string() }),
  demo: () => ({ headline: 'demo' }),
};
const LIVE = JSON.stringify({ headline: 'live' });
const rateLimit = Object.assign(new Error('Too many requests'), { status: 429 });
const noSleep = () => Promise.resolve();
const using = (...models: Generate[]): Connection => ({
  provider: 'Gemini',
  routes: models.map((generate, index) => ({ model: `model-${index + 1}`, generate })),
  entryTokenBudget: null,
});

describe('createAiClient', () => {
  it('uses the demo when every model is out of reach', async () => {
    const offline = vi.fn<Generate>().mockRejectedValue(new Error('network'));
    const result = await createAiClient(noSleep)(task, using(offline, offline));
    expect(result).toMatchObject({ data: { headline: 'demo' }, source: 'demo', model: null, reason: 'offline' });
  });

  it('moves to the fallback model, then rests the one that failed', async () => {
    const first = vi.fn<Generate>().mockRejectedValue(new Error('timeout'));
    const second = vi.fn<Generate>().mockResolvedValue(LIVE);
    const run = createAiClient(noSleep);
    expect(await run(task, using(first, second))).toMatchObject({ source: 'live', model: 'model-2' });
    await run({ ...task, prompt: 'A different question' }, using(first, second));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('stops at once when the key has no credit', async () => {
    const first = vi.fn<Generate>().mockRejectedValue(Object.assign(new Error('Pay'), { status: 402 }));
    const second = vi.fn<Generate>().mockResolvedValue(LIVE);
    expect(await createAiClient(noSleep)(task, using(first, second))).toMatchObject({ source: 'demo', reason: 'no-credit' });
    expect(second).not.toHaveBeenCalled();
  });

  it('generates identical input once and serves the second from cache', async () => {
    const generate = vi.fn<Generate>().mockResolvedValue(LIVE);
    const run = createAiClient(noSleep);
    expect(await run(task, using(generate))).toMatchObject({ source: 'live', cached: false });
    expect(await run(task, using(generate))).toMatchObject({ data: { headline: 'live' }, source: 'live', cached: true });
    expect(generate).toHaveBeenCalledTimes(1);

    await run({ ...task, prompt: 'A different question' }, using(generate));
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('retries a 429 and then succeeds', async () => {
    const generate = vi.fn<Generate>().mockRejectedValueOnce(rateLimit).mockResolvedValue(LIVE);
    const sleep = vi.fn(noSleep);
    expect(await createAiClient(sleep)(task, using(generate))).toMatchObject({ source: 'live', reason: null });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('falls back after repeated 429s without caching the demo', async () => {
    const generate = vi.fn<Generate>().mockRejectedValue(rateLimit);
    const run = createAiClient(noSleep);
    expect(await run(task, using(generate))).toMatchObject({ source: 'demo', cached: false, reason: 'rate-limit' });

    generate.mockResolvedValue(LIVE);
    expect(await run(task, using(generate))).toMatchObject({ source: 'live', cached: false });
  });

  it.each(['not json', '{"headline": 7}'])('falls back when the response is unusable: %s', async (response) => {
    const generate = vi.fn<Generate>().mockResolvedValue(response);
    expect(await createAiClient(noSleep)(task, using(generate))).toMatchObject({ source: 'demo', reason: 'bad-response' });
  });
});
