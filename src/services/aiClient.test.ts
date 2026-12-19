import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createRateLimiter } from '../utils/rateLimiter';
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
  entryTokenBudget: 1_000,
});

describe('createAiClient', () => {
  it('uses the demo when every model is out of reach', async () => {
    const offline = vi.fn<Generate>().mockRejectedValue(new Error('network'));
    const result = await createAiClient({ sleep: noSleep })(task, using(offline, offline));
    expect(result).toMatchObject({ data: { headline: 'demo' }, source: 'demo', model: null, reason: 'offline' });
  });

  it('moves to the fallback model, then rests the one that failed', async () => {
    const first = vi.fn<Generate>().mockRejectedValue(new Error('timeout'));
    const second = vi.fn<Generate>().mockResolvedValue(LIVE);
    const run = createAiClient({ sleep: noSleep });
    expect(await run(task, using(first, second))).toMatchObject({ source: 'live', model: 'model-2' });
    await run({ ...task, prompt: 'A different question' }, using(first, second));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('stops at once when the key has no credit', async () => {
    const first = vi.fn<Generate>().mockRejectedValue(Object.assign(new Error('Pay'), { status: 402 }));
    const second = vi.fn<Generate>().mockResolvedValue(LIVE);
    expect(await createAiClient({ sleep: noSleep })(task, using(first, second))).toMatchObject({ source: 'demo', reason: 'no-credit' });
    expect(second).not.toHaveBeenCalled();
  });

  it('generates identical input once and serves the second from cache', async () => {
    const generate = vi.fn<Generate>().mockResolvedValue(LIVE);
    const run = createAiClient({ sleep: noSleep });
    expect(await run(task, using(generate))).toMatchObject({ source: 'live', cached: false });
    expect(await run(task, using(generate))).toMatchObject({ data: { headline: 'live' }, source: 'live', cached: true });
    expect(generate).toHaveBeenCalledTimes(1);

    await run({ ...task, prompt: 'A different question' }, using(generate));
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('retries a 429 and then succeeds', async () => {
    const generate = vi.fn<Generate>().mockRejectedValueOnce(rateLimit).mockResolvedValue(LIVE);
    const sleep = vi.fn(noSleep);
    expect(await createAiClient({ sleep })(task, using(generate))).toMatchObject({ source: 'live', reason: null });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('falls back after repeated 429s without caching the demo', async () => {
    const generate = vi.fn<Generate>().mockRejectedValue(rateLimit);
    const run = createAiClient({ sleep: noSleep });
    expect(await run(task, using(generate))).toMatchObject({ source: 'demo', cached: false, reason: 'rate-limit' });

    generate.mockResolvedValue(LIVE);
    expect(await run(task, using(generate))).toMatchObject({ source: 'live', cached: false });
  });

  it.each(['not json', '{"headline": 7}'])('falls back when the response is unusable: %s', async (response) => {
    const generate = vi.fn<Generate>().mockResolvedValue(response);
    expect(await createAiClient({ sleep: noSleep })(task, using(generate))).toMatchObject({ source: 'demo', reason: 'bad-response' });
  });

  it('starts the fallback when the first model is slow, and takes the first answer', async () => {
    const slow = vi.fn<Generate>().mockReturnValue(new Promise<string>(() => undefined));
    const quick = vi.fn<Generate>().mockResolvedValue(LIVE);
    const run = createAiClient({ sleep: noSleep, headStartMs: 1 });
    expect(await run(task, using(slow, quick))).toMatchObject({ source: 'live', model: 'model-2' });
  });

  it('pauses live requests after a burst, but still serves saved answers', async () => {
    const generate = vi.fn<Generate>().mockResolvedValue(LIVE);
    const run = createAiClient({ sleep: noSleep, limiter: createRateLimiter(1, 60_000) });
    await run(task, using(generate));
    expect(await run({ ...task, prompt: 'Second' }, using(generate))).toMatchObject({ source: 'demo', reason: 'too-fast' });
    expect(await run(task, using(generate))).toMatchObject({ source: 'live', cached: true });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('keeps only the 50 most recent answers', async () => {
    const generate = vi.fn<Generate>().mockResolvedValue(LIVE);
    const run = createAiClient({ sleep: noSleep, limiter: { tryAcquire: () => true } });
    for (let index = 0; index <= 50; index += 1) await run({ ...task, prompt: `Question ${index}` }, using(generate));
    expect(await run({ ...task, prompt: 'Question 50' }, using(generate))).toMatchObject({ cached: true });
    expect(await run({ ...task, prompt: 'Question 0' }, using(generate))).toMatchObject({ cached: false });
  });
});
