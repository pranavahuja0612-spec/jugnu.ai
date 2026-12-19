import { z } from 'zod';
import type { FallbackReason, Provenance } from '../types';
import { hashText } from '../utils/hash';

const RETRY_DELAYS_MS = [1000, 2500];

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
  /** Local result used when live Gemini is not available. */
  demo: () => T;
}
export interface AiResult<T> extends Provenance {
  data: T;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Finds an HTTP status on errors from any of the Google SDKs. */
function statusOf(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null;
  if ('status' in error && typeof error.status === 'number') return error.status;
  if ('statusCode' in error && typeof error.statusCode === 'number') return error.statusCode;
  if ('customErrorData' in error) return statusOf(error.customErrorData);
  return null;
}

function reasonFor(error: unknown): FallbackReason {
  const status = statusOf(error);
  if (status === 429) return 'rate-limit';
  if (status === 402) return 'no-credit';
  if (status === 400 || status === 401 || status === 403) return 'refused';
  if (error instanceof z.ZodError || error instanceof SyntaxError) return 'bad-response';
  return 'offline';
}

/** Adds caching, retries, response checks, and a demo fallback around any generate function. */
export function createAiClient(sleep: (ms: number) => Promise<void> = wait) {
  const cache = new Map<string, string>();

  async function generateWithRetry(generate: Generate, request: GenerateRequest): Promise<string> {
    for (const delay of RETRY_DELAYS_MS) {
      try {
        return await generate(request);
      } catch (error) {
        const status = statusOf(error);
        if (status !== 429 && status !== 503) throw error;
        await sleep(delay);
      }
    }
    return generate(request);
  }

  return async function run<T>(task: AiTask<T>, generate: Generate | null): Promise<AiResult<T>> {
    if (!generate) return { data: task.demo(), source: 'demo', cached: false, reason: 'not-connected' };

    const cacheKey = `${task.name}:${hashText(task.system + task.prompt)}`;
    const saved = cache.get(cacheKey);
    try {
      const request = { system: task.system, prompt: task.prompt, schema: z.toJSONSchema(task.schema) };
      const text = saved ?? (await generateWithRetry(generate, request));
      const data = task.schema.parse(JSON.parse(text));
      cache.set(cacheKey, text);
      return { data, source: 'live', cached: saved !== undefined, reason: null };
    } catch (error) {
      return { data: task.demo(), source: 'demo', cached: false, reason: reasonFor(error) };
    }
  };
}
