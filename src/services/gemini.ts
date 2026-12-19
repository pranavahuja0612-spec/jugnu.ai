import { FIREBASE_CONFIG, GEMINI_MODEL } from '../config';
import { createAiClient, type Generate } from './aiClient';

const TIMEOUT_MS = 60_000;

/**
 * Local development only. A production build always gets an empty string here, so a key
 * in .env.local can never end up inside the public website.
 */
const LOCAL_DEV_KEY: string = import.meta.env.DEV ? (import.meta.env.VITE_GEMINI_API_KEY ?? '') : '';

/** Calls Gemini directly with the local development key. Google is asked not to store the request. */
const withKey =
  (apiKey: string): Generate =>
  async ({ system, prompt, schema }) => {
    const { GoogleGenAI } = await import('@google/genai');
    const client = new GoogleGenAI({ apiKey });
    const interaction = await client.interactions.create(
      {
        model: GEMINI_MODEL,
        system_instruction: system,
        input: prompt,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'low' },
        store: false,
      },
      { timeout: TIMEOUT_MS, maxRetries: 0 },
    );
    return interaction.output_text ?? '';
  };

/** Calls Gemini through Firebase AI Logic, so the hosted site never holds a Gemini key. */
const hosted: Generate = async ({ system, prompt, schema }) => {
  const [{ getApps, initializeApp }, { getAI, getGenerativeModel, GoogleAIBackend }] = await Promise.all([
    import('firebase/app'),
    import('firebase/ai'),
  ]);
  const app = getApps()[0] ?? initializeApp(FIREBASE_CONFIG);
  const model = getGenerativeModel(
    getAI(app, { backend: new GoogleAIBackend() }),
    {
      model: GEMINI_MODEL,
      systemInstruction: system,
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
    },
    { timeout: TIMEOUT_MS },
  );
  return (await model.generateContent(prompt)).response.text();
};

/** Local development can use its own key. The public site always goes through Firebase. */
export function selectConnection(): Generate {
  return LOCAL_DEV_KEY ? withKey(LOCAL_DEV_KEY) : hosted;
}

export const runAi = createAiClient();
