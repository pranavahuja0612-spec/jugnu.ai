import { FIREBASE_CONFIG, FREE_MODELS } from '../config';
import type { ProviderName } from '../types';
import type { Generate } from './aiClient';

const FIRST_MODEL_TIMEOUT_MS = 8_000;
const LAST_MODEL_TIMEOUT_MS = 45_000;

/** Groq's free plan allows 8,000 tokens a minute, counting the prompt and the reserved answer. */
const GROQ_ENTRY_TOKENS = 3_400;
const GROQ_ANSWER_TOKENS = 2_800;

export interface ModelRoute {
  model: string;
  generate: Generate;
}
export interface Connection {
  provider: ProviderName;
  /** Tried in order. The last one is the fallback. */
  routes: ModelRoute[];
  /** Most tokens of entries to send at once, or null for no limit. */
  entryTokenBudget: number | null;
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

const routesFor = (provider: ProviderName, make: (model: string, timeout: number) => Generate): ModelRoute[] =>
  FREE_MODELS[provider].map((model, index, all) => ({
    model,
    generate: make(model, index === all.length - 1 ? LAST_MODEL_TIMEOUT_MS : FIRST_MODEL_TIMEOUT_MS),
  }));

const geminiWithKey =
  (apiKey: string) =>
  (model: string, timeout: number): Generate =>
  async ({ system, prompt, schema }) => {
    const { GoogleGenAI } = await import('@google/genai');
    const interaction = await new GoogleGenAI({ apiKey }).interactions.create(
      {
        model,
        system_instruction: system,
        input: prompt,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'low' },
        store: false,
      },
      { timeout, maxRetries: 0 },
    );
    return interaction.output_text ?? '';
  };

/** Gemini through Firebase AI Logic, so the public site never holds a Gemini key. */
const geminiHosted =
  (modelName: string, timeout: number): Generate =>
  async ({ system, prompt, schema }) => {
    const [{ getApps, initializeApp }, { getAI, getGenerativeModel, GoogleAIBackend }] = await Promise.all([
      import('firebase/app'),
      import('firebase/ai'),
    ]);
    const app = getApps()[0] ?? initializeApp(FIREBASE_CONFIG);
    const model = getGenerativeModel(
      getAI(app, { backend: new GoogleAIBackend() }),
      {
        model: modelName,
        systemInstruction: system,
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
      },
      { timeout },
    );
    return (await model.generateContent(prompt)).response.text();
  };

/** Groq and OpenRouter both speak the OpenAI chat format. */
const openAiCompatible =
  (url: string, apiKey: string, extras: Record<string, unknown>) =>
  (model: string, timeout: number): Generate =>
  async ({ system, prompt, schema }) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(timeout),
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

/** Recognises a key by how it starts. Returns null when it matches no supported provider. */
export function detectProvider(key: string): ProviderName | null {
  if (key.length < 20 || /\s/.test(key)) return null;
  if (key.startsWith('gsk_')) return 'Groq';
  if (key.startsWith('sk-or-')) return 'OpenRouter';
  return key.startsWith('AIza') || key.startsWith('AQ.') ? 'Gemini' : null;
}

const hosted: Connection = { provider: 'Gemini', routes: routesFor('Gemini', geminiHosted), entryTokenBudget: null };

/** Hosted Gemini when there is no usable key. Otherwise the free models of the key's provider. */
export function connectionFor(key = ''): Connection {
  const provider = detectProvider(key);
  switch (provider) {
    case 'Gemini':
      return { provider, routes: routesFor(provider, geminiWithKey(key)), entryTokenBudget: null };
    case 'Groq': {
      const url = 'https://api.groq.com/openai/v1/chat/completions';
      const extras = { max_completion_tokens: GROQ_ANSWER_TOKENS, reasoning_effort: 'low' };
      return { provider, routes: routesFor(provider, openAiCompatible(url, key, extras)), entryTokenBudget: GROQ_ENTRY_TOKENS };
    }
    case 'OpenRouter': {
      const url = 'https://openrouter.ai/api/v1/chat/completions';
      const extras = { provider: { require_parameters: true } };
      return { provider, routes: routesFor(provider, openAiCompatible(url, key, extras)), entryTokenBudget: null };
    }
    default:
      return hosted;
  }
}
