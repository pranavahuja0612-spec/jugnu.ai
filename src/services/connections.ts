import { FREE_MODELS } from '../config';
import type { ProviderName } from '../types';
import type { Generate } from './aiClient';
import { geminiHosted, geminiWithKey, prepareHosted, TIMEOUT_MS } from './gemini';

/** Keeps one request well inside the free plans and quick to answer. */
const DEFAULT_ENTRY_TOKENS = 30_000;
/** Groq's free plan allows 8,000 tokens a minute, counting the prompt and the reserved answer. */
const GROQ_ENTRY_TOKENS = 3_400;
export const GROQ_ANSWER_TOKENS = 2_800;

export interface ModelRoute {
  model: string;
  generate: Generate;
}
export interface Connection {
  provider: ProviderName;
  /** The first choice, then the fallback. */
  routes: ModelRoute[];
  /** Most tokens of entries to send in one request. */
  entryTokenBudget: number;
  /** Loads what the provider needs, so a slow first download does not count against the first model. */
  prepare?: () => Promise<unknown>;
}

/** An HTTP failure, with the wait the provider asked for. */
class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterMs: number,
  ) {
    super(`Request failed with status ${status}`);
  }
}

/** Groq and OpenRouter both speak the OpenAI chat format. */
const openAiCompatible =
  (url: string, apiKey: string, extras: Record<string, unknown>) =>
  (model: string): Generate =>
  async ({ system, prompt, schema, signal }) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'jugnu_result', strict: true, schema } },
        ...extras,
      }),
    });
    if (!response.ok) throw new HttpError(response.status, Number(response.headers.get('retry-after') ?? 0) * 1000);
    const body: { choices?: { message?: { content?: string | null } }[] } = await response.json();
    return body.choices?.[0]?.message?.content ?? '';
  };

const connect = (
  provider: ProviderName,
  generateWith: (model: string) => Generate,
  entryTokenBudget = DEFAULT_ENTRY_TOKENS,
): Connection => ({
  provider,
  routes: FREE_MODELS[provider].map((model) => ({ model, generate: generateWith(model) })),
  entryTokenBudget,
});

/** Recognises a key by how it starts. Returns null when it matches no supported provider. */
export function detectProvider(key: string): ProviderName | null {
  if (key.length < 20 || /\s/.test(key)) return null;
  if (key.startsWith('gsk_')) return 'Groq';
  if (key.startsWith('sk-or-')) return 'OpenRouter';
  return key.startsWith('AIza') || key.startsWith('AQ.') ? 'Gemini' : null;
}

const hosted: Connection = { ...connect('Gemini', geminiHosted), prepare: prepareHosted };

/** Hosted Gemini when there is no usable key. Otherwise the free models of the key's provider. */
export function connectionFor(key = ''): Connection {
  switch (detectProvider(key)) {
    case 'Gemini':
      return connect('Gemini', geminiWithKey(key));
    case 'Groq': {
      const extras = { max_completion_tokens: GROQ_ANSWER_TOKENS, reasoning_effort: 'low' };
      return connect('Groq', openAiCompatible('https://api.groq.com/openai/v1/chat/completions', key, extras), GROQ_ENTRY_TOKENS);
    }
    case 'OpenRouter': {
      const extras = { provider: { require_parameters: true } };
      return connect('OpenRouter', openAiCompatible('https://openrouter.ai/api/v1/chat/completions', key, extras));
    }
    default:
      return hosted;
  }
}
