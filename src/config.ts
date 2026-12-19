import type { FirebaseOptions } from 'firebase/app';

export const GEMINI_MODEL = 'gemini-helium';

/**
 * Public Firebase web config, filled in when the site is connected to Firebase.
 * These values identify the project and are safe to publish. They are not the Gemini key,
 * which stays on Google's servers when the app uses Firebase AI Logic.
 */
export const FIREBASE_CONFIG: FirebaseOptions | null = null;
