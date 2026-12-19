import type { GenerativeModel } from 'firebase/ai';
import { FIREBASE_CONFIG } from '../config';
import type { Generate } from './aiClient';

export const TIMEOUT_MS = 15_000;
/** Privacy tools can block reCAPTCHA Enterprise without any error, so App Check gets this long to answer. */
const APP_CHECK_TIMEOUT_MS = 2_500;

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
  let app = initializeApp(FIREBASE_CONFIG);
  if (RECAPTCHA_SITE_KEY) {
    const { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider } = await import('firebase/app-check');
    const appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
    const isVerified = await Promise.race([
      getToken(appCheck).then(
        () => true,
        () => false,
      ),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), APP_CHECK_TIMEOUT_MS)),
    ]);
    // Without a token, ask anyway and let Firebase decide. If App Check is enforced it refuses at once.
    if (!isVerified) app = initializeApp(FIREBASE_CONFIG, 'without-app-check');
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

export function prepareHosted() {
  firebase ??= connectFirebase().catch((error: unknown) => {
    // Lets the next request try again, for example after a dropped connection.
    firebase = null;
    throw error;
  });
  return firebase;
}

/** Gemini through Firebase AI Logic, so the public site never holds a Gemini key. */
export const geminiHosted =
  (model: string): Generate =>
  async ({ system, prompt, schema, signal }) => {
    const createModel = await prepareHosted();
    signal.throwIfAborted();
    return (await createModel(model, system, schema).generateContent(prompt, { signal })).response.text();
  };

/** Gemini with the user's own key, held in memory. Google is asked not to store the request. */
export const geminiWithKey =
  (apiKey: string) =>
  (model: string): Generate =>
  async ({ system, prompt, schema, signal }) => {
    const { GoogleGenAI } = await import('@google/genai');
    signal.throwIfAborted();
    const interaction = await new GoogleGenAI({ apiKey }).interactions.create(
      {
        model,
        system_instruction: system,
        input: prompt,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'low' },
        store: false,
      },
      // A signal of our own replaces the SDK's timeout, so it carries the time limit too.
      { signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]), maxRetries: 0 },
    );
    return interaction.output_text ?? '';
  };
