import { z } from 'zod/mini';
import type { FallbackReason, Provenance } from '../types';
import { hashText } from '../utils/hash';
import { createLruCache } from '../utils/lruCache';
import { createRateLimiter, type RateLimiter } from '../utils/rateLimiter';
import type { Connection, ModelRoute } from './connections';

const RETRY_DELAY_MS = 1_000;
/** If a provider asks for a longer pause than this, the demo result is shown instead. */
const MAX_RETRY_WAIT_MS = 2_000;
/** No request may keep the user waiting longer than this in total. */
const DEADLINE_MS = 20_000;
/** A model that just failed is skipped for this long, so later clicks stay fast. */
const REST_MS = 5 * 60_000;
/** How long the first model has before the fallback starts as well. */
const HEAD_START_MS = 1_500;
const MAX_CACHED_ANSWERS = 50;
const MAX_REQUESTS_PER_MINUTE = 12;

export interface GenerateRequest {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  /** Aborts once the answer is no longer wanted: another model won, the deadline passed, or the user moved on. */
  signal: AbortSignal;
}
export type Generate = (request: GenerateRequest) => Promise<string>;

export interface AiTask<T> {
  name: string;
  system: string;
  prompt: string;
  schema: z.ZodMiniType<T>;
  /** Local result used when no live model is available. */
  demo: () => T | Promise<T>;
}
export interface AiResult<T> extends Provenance {
  data: T;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Finds an HTTP status on errors from any provider. */
function statusOf(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null;
  if ('status' in error && typeof error.status === 'number') return error.status;
  if ('statusCode' in error && typeof error.statusCode === 'number') return error.statusCode;
  if ('customErrorData' in error) return statusOf(error.customErrorData);
  return null;
}

const requestedWait = (error: unknown) =>
  typeof error === 'object' && error !== null && 'retryAfterMs' in error && typeof error.retryAfterMs === 'number'
    ? error.retryAfterMs
    : 0;

/** Google reports a used-up prepaid balance as a 429, but waiting never fixes it. */
const isOutOfCredit = (error: unknown) =>
  statusOf(error) === 402 || (statusOf(error) === 429 && error instanceof Error && /prepay|credits?\b/i.test(error.message));

const isUnreadable = (error: unknown) => error instanceof z.core.$ZodError || error instanceof SyntaxError;

function reasonFor(error: unknown): FallbackReason {
  const status = statusOf(error);
  if (isOutOfCredit(error)) return 'no-credit';
  if (status === 429 || status === 413) return 'rate-limit';
  if (status === 400 || status === 401 || status === 403) return 'refused';
  if (isUnreadable(error)) return 'bad-response';
  return 'offline';
}

/** Problems no retry or other model can fix: a refused key or app, no credit, or no connection at all. */
function isHardFailure(error: unknown): boolean {
  if (isOutOfCredit(error)) return true;
  const status = statusOf(error);
  return status === null ? !isUnreadable(error) : [400, 401, 403].includes(status);
}

interface ClientOptions {
  sleep?: (ms: number) => Promise<void>;
  limiter?: RateLimiter;
  headStartMs?: number;
  deadlineMs?: number;
}

/** Adds caching, a request limit, a fallback model, retries, response checks, and a demo fallback to a connection. */
export function createAiClient({
  sleep = wait,
  limiter = createRateLimiter(MAX_REQUESTS_PER_MINUTE, 60_000),
  headStartMs = HEAD_START_MS,
  deadlineMs = DEADLINE_MS,
}: ClientOptions = {}) {
  const cache = createLruCache<{ text: string; model: string }>(MAX_CACHED_ANSWERS);
  const restingUntil = new Map<string, number>();

  async function withRetry(route: ModelRoute, request: GenerateRequest): Promise<string> {
    try {
      return await route.generate(request);
    } catch (error) {
      const pause = Math.max(RETRY_DELAY_MS, requestedWait(error));
      const isBusy = [429, 503].includes(statusOf(error) ?? 0);
      if (!isBusy || isHardFailure(error) || pause > MAX_RETRY_WAIT_MS) throw error;
      await sleep(pause);
      request.signal.throwIfAborted();
      return route.generate(request);
    }
  }

  /**
   * Asks the first model. If it fails or is slow, the fallback joins in and the first good answer
   * wins. A hard failure stops straight away, because no other model would do better.
   */
  async function callModels<T>([first, fallback]: ModelRoute[], request: GenerateRequest, read: (text: string) => T) {
    if (!first) throw new Error('No models are configured');
    const finish = async (route: ModelRoute, pending: Promise<string>) => {
      const text = await pending;
      return { text, data: read(text), model: route.model };
    };
    if (!fallback) return finish(first, withRetry(first, request));
    if ((restingUntil.get(first.model) ?? 0) > Date.now()) return finish(fallback, withRetry(fallback, request));

    const firstAnswer = finish(first, first.generate(request));
    const [early] = await Promise.race([Promise.allSettled([firstAnswer]), wait(headStartMs).then(() => [null] as const)]);
    if (early?.status === 'fulfilled') return early.value;
    if (early && isHardFailure(early.reason)) throw early.reason;

    // A request the user cancelled says nothing about how fast the model is.
    request.signal.throwIfAborted();
    restingUntil.set(first.model, Date.now() + REST_MS);
    const fallbackAnswer = finish(fallback, withRetry(fallback, request));
    if (early) return fallbackAnswer;
    return Promise.any([firstAnswer, fallbackAnswer]).catch((error: unknown) => {
      throw error instanceof AggregateError ? error.errors.at(-1) : error;
    });
  }

  /** Rejects only when the caller's own signal aborts. Every other problem gives the demo result. */
  async function run<T>(
    task: AiTask<T>,
    { provider, routes, prepare }: Connection,
    caller?: AbortSignal,
  ): Promise<AiResult<T>> {
    caller?.throwIfAborted();
    const cacheKey = hashText([provider, task.name, task.system, task.prompt].join('\n'));
    const read = (text: string) => task.schema.parse(JSON.parse(text));
    const saved = cache.get(cacheKey);
    if (saved) return { data: read(saved.text), source: 'live', provider, model: saved.model, cached: true, reason: null };
    if (!limiter.tryAcquire()) {
      return { data: await task.demo(), source: 'demo', provider, model: null, cached: false, reason: 'too-fast' };
    }
    // Aborted when the caller cancels or this run ends, which stops the losing model and anything past the deadline.
    const cancel = new AbortController();
    const stop = () => cancel.abort(caller?.reason);
    caller?.addEventListener('abort', stop);
    const cancelled = new Promise<never>((_resolve, reject) => {
      cancel.signal.addEventListener('abort', () => reject(cancel.signal.reason));
    });
    try {
      const { $schema: _dialect, ...schema } = z.toJSONSchema(task.schema);
      const request = { system: task.system, prompt: task.prompt, schema, signal: cancel.signal };
      const answer = async () => {
        await prepare?.();
        cancel.signal.throwIfAborted();
        return callModels(routes, request, read);
      };
      const tooSlow = wait(deadlineMs).then(() => Promise.reject(new Error('No answer in time')));
      const { text, data, model } = await Promise.race([answer(), tooSlow, cancelled]);
      cache.set(cacheKey, { text, model });
      return { data, source: 'live', provider, model, cached: false, reason: null };
    } catch (error) {
      caller?.throwIfAborted();
      return { data: await task.demo(), source: 'demo', provider, model: null, cached: false, reason: reasonFor(error) };
    } finally {
      caller?.removeEventListener('abort', stop);
      cancel.abort();
    }
  }

  /** Drops every saved answer. The request limit stays, so wiping is no way around it. */
  const forget = () => {
    cache.clear();
    restingUntil.clear();
  };
  return Object.assign(run, { forget });
}
