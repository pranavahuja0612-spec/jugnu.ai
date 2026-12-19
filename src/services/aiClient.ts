import { z } from 'zod';
import type { FallbackReason, Provenance } from '../types';
import { hashText } from '../utils/hash';
import type { Connection, ModelRoute } from './connections';

const RETRY_DELAYS_MS = [1000, 2500];
const MAX_WAIT_MS = 20_000;
/** A model that just failed is skipped for this long, so later clicks stay fast. */
const REST_MS = 5 * 60_000;

export interface GenerateRequest {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
}
export type Generate = (request: GenerateRequest) => Promise<string>;

export interface AiTask<T> {
  name: string;
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  /** Local result used when no live model is available. */
  demo: () => T;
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
    ? Math.min(error.retryAfterMs, MAX_WAIT_MS)
    : 0;

function reasonFor(error: unknown): FallbackReason {
  const status = statusOf(error);
  if (status === 429 || status === 413) return 'rate-limit';
  if (status === 402) return 'no-credit';
  if (status === 400 || status === 401 || status === 403) return 'refused';
  if (error instanceof z.ZodError || error instanceof SyntaxError) return 'bad-response';
  return 'offline';
}

/** Adds caching, a fallback model, retries, response checks, and a demo fallback to a connection. */
export function createAiClient(sleep: (ms: number) => Promise<void> = wait) {
  const cache = new Map<string, { text: string; model: string }>();
  const restingUntil = new Map<string, number>();

  async function withRetry(route: ModelRoute, request: GenerateRequest): Promise<string> {
    for (const delay of RETRY_DELAYS_MS) {
      try {
        return await route.generate(request);
      } catch (error) {
        const status = statusOf(error);
        if (status !== 429 && status !== 503) throw error;
        await sleep(Math.max(delay, requestedWait(error)));
      }
    }
    return route.generate(request);
  }

  /** Tries each model once, then retries on the last. A rejected key stops straight away. */
  async function callModels<T>(routes: ModelRoute[], request: GenerateRequest, read: (text: string) => T) {
    const [fallback, ...preferred] = routes.toReversed();
    if (!fallback) throw new Error('No models are configured');
    for (const route of preferred.toReversed()) {
      if ((restingUntil.get(route.model) ?? 0) > Date.now()) continue;
      try {
        const text = await route.generate(request);
        return { text, data: read(text), model: route.model };
      } catch (error) {
        if ([401, 402, 403].includes(statusOf(error) ?? 0)) throw error;
        restingUntil.set(route.model, Date.now() + REST_MS);
      }
    }
    const text = await withRetry(fallback, request);
    return { text, data: read(text), model: fallback.model };
  }

  return async function run<T>(task: AiTask<T>, { provider, routes }: Connection): Promise<AiResult<T>> {
    const cacheKey = hashText([provider, task.name, task.system, task.prompt].join('\n'));
    const read = (text: string) => task.schema.parse(JSON.parse(text));
    const saved = cache.get(cacheKey);
    if (saved) return { data: read(saved.text), source: 'live', provider, model: saved.model, cached: true, reason: null };
    try {
      const { $schema: _dialect, ...schema } = z.toJSONSchema(task.schema);
      const { text, data, model } = await callModels(routes, { system: task.system, prompt: task.prompt, schema }, read);
      cache.set(cacheKey, { text, model });
      return { data, source: 'live', provider, model, cached: false, reason: null };
    } catch (error) {
      return { data: task.demo(), source: 'demo', provider, model: null, cached: false, reason: reasonFor(error) };
    }
  };
}
