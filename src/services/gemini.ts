import type { GenerativeModel } from 'firebase/ai';
import { FIREBASE_CONFIG } from '../config';
import type { Generate } from './aiClient';

export const TIMEOUT_MS = 25_000;

/**
 * Firebase App Check proves that requests come from this site, which protects the Gemini quota.
 * It switches on when VITE_RECAPTCHA_SITE_KEY is set at build time. The key is public by design.
 */
const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? '';

async function connectFirebase() {
  const [{ initializeApp }, { getAI, getGenerativeModel, GoogleAIBackend }] = await Promise.all([
    import('firebase/app'),
    import('firebase/ai'),
  ]);
  const app = initializeApp(FIREBASE_CONFIG);
  if (RECAPTCHA_SITE_KEY) {
    const { initializeAppCheck, ReCaptchaV3Provider } = await import('firebase/app-check');
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
  }
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  return (model: string, system: string, schema: Record<string, unknown>): GenerativeModel =>
    getGenerativeModel(
      ai,
      {
        model,
        systemInstruction: system,
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
      },
      { timeout: TIMEOUT_MS },
    );
}

let firebase: ReturnType<typeof connectFirebase> | null = null;

/** Gemini through Firebase AI Logic, so the public site never holds a Gemini key. */
export const geminiHosted =
  (model: string): Generate =>
  async ({ system, prompt, schema }) => {
    firebase ??= connectFirebase();
    const createModel = await firebase.catch((error: unknown) => {
      // Lets the next request try again, for example after a dropped connection.
      firebase = null;
      throw error;
    });
    return (await createModel(model, system, schema).generateContent(prompt)).response.text();
  };

/** Gemini with the user's own key, held in memory. Google is asked not to store the request. */
export const geminiWithKey =
  (apiKey: string) =>
  (model: string): Generate =>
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
      { timeout: TIMEOUT_MS, maxRetries: 0 },
    );
    return interaction.output_text ?? '';
  };
