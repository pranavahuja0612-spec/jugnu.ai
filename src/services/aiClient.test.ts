import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod/mini';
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
  it.each([
    [400, 'refused'],
    [401, 'refused'],
    [402, 'no-credit'],
    [403, 'refused'],
    [undefined, 'offline'],
  ])('goes straight to the demo on status %s, with no retry or second model', async (status, reason) => {
    const first = vi.fn<Generate>().mockRejectedValue(Object.assign(new Error('blocked'), { status }));
    const second = vi.fn<Generate>().mockResolvedValue(LIVE);
    const sleep = vi.fn(noSleep);
    const result = await createAiClient({ sleep })(task, using(first, second));
    expect(result).toMatchObject({ data: { headline: 'demo' }, source: 'demo', model: null, reason });
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  it('treats a used-up prepaid balance as final, although it arrives as a 429', async () => {
    const empty = vi.fn<Generate>().mockRejectedValue(Object.assign(new Error('Your prepayment credits are depleted'), { status: 429 }));
    expect(await createAiClient({ sleep: noSleep })(task, using(empty, empty))).toMatchObject({ source: 'demo', reason: 'no-credit' });
    expect(empty).toHaveBeenCalledOnce();
  });

  it('does not wait when the provider asks for a long pause', async () => {
    const busy = vi.fn<Generate>().mockRejectedValue(Object.assign(new Error('Busy'), { status: 429, retryAfterMs: 30_000 }));
    expect(await createAiClient({ sleep: noSleep })(task, using(busy))).toMatchObject({ source: 'demo', reason: 'rate-limit' });
    expect(busy).toHaveBeenCalledOnce();
  });

  it('gives up at the deadline when nothing ever answers', async () => {
    const silent = vi.fn<Generate>().mockReturnValue(new Promise<string>(() => undefined));
    const run = createAiClient({ sleep: noSleep, deadlineMs: 5 });
    expect(await run(task, using(silent, silent))).toMatchObject({ source: 'demo', reason: 'offline' });
    const stuck = { ...using(silent), prepare: () => new Promise(() => undefined) };
    expect(await run(task, stuck)).toMatchObject({ source: 'demo', reason: 'offline' });
  });

  it('moves to the fallback model, then rests the one that failed', async () => {
    const first = vi.fn<Generate>().mockRejectedValue(Object.assign(new Error('Overloaded'), { status: 503 }));
    const second = vi.fn<Generate>().mockResolvedValue(LIVE);
    const run = createAiClient({ sleep: noSleep });
    expect(await run(task, using(first, second))).toMatchObject({ source: 'live', model: 'model-2' });
    await run({ ...task, prompt: 'A different question' }, using(first, second));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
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

  /** A model that never answers, and records the signal it was given. */
  const hanging = (signals: AbortSignal[]): Generate => ({ signal }) => {
    signals.push(signal);
    return new Promise<string>(() => undefined);
  };

  it('aborts the losing model once the other one answers', async () => {
    const signals: AbortSignal[] = [];
    const run = createAiClient({ sleep: noSleep, headStartMs: 1 });
    expect(await run(task, using(hanging(signals), () => Promise.resolve(LIVE)))).toMatchObject({ model: 'model-2' });
    expect(signals.map((signal) => signal.aborted)).toEqual([true]);
  });

  it('stops at once when the caller cancels, with no demo result and no other model', async () => {
    const signals: AbortSignal[] = [];
    const second = vi.fn<Generate>().mockResolvedValue(LIVE);
    const demo = vi.fn(task.demo);
    const run = createAiClient({ sleep: noSleep, headStartMs: 200 });
    const caller = new AbortController();
    const result = run({ ...task, demo }, using(hanging(signals), second), caller.signal);
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    caller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(signals[0]?.aborted).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(second).not.toHaveBeenCalled();
    expect(demo).not.toHaveBeenCalled();

    // The cancelled model is not treated as slow, so it still goes first next time.
    expect(await run(task, using(() => Promise.resolve(LIVE), second))).toMatchObject({ model: 'model-1' });
  });

  it('aborts every request still running at the deadline, and starts nothing after it', async () => {
    const signals: AbortSignal[] = [];
    const run = createAiClient({ sleep: noSleep, headStartMs: 1, deadlineMs: 20 });
    expect(await run(task, using(hanging(signals), hanging(signals)))).toMatchObject({ source: 'demo' });
    expect(signals.map((signal) => signal.aborted)).toEqual([true, true]);

    const late = vi.fn<Generate>().mockResolvedValue(LIVE);
    let finishPreparing = () => {};
    const slowStart = { ...using(late), prepare: () => new Promise<void>((resolve) => (finishPreparing = resolve)) };
    await run({ ...task, prompt: 'Slow start' }, slowStart);
    finishPreparing();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(late).not.toHaveBeenCalled();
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
