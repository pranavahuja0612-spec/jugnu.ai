import type { FirebaseOptions } from 'firebase/app';

/**
 * Free-tier models only, tried in order. Never add a paid-only model here:
 * src/services/connections.test.ts fails if one appears.
 */
export const FREE_MODELS = {
  Gemini: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'],
  Groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
  OpenRouter: ['z-ai/glm-5.3:free', 'openrouter/free'],
} as const;

/**
 * Public Firebase web config. These values identify the project and are safe to publish.
 * This is not a Gemini key: Firebase AI Logic keeps that on Google's servers.
 */
export const FIREBASE_CONFIG: FirebaseOptions = {
  projectId: 'promptwars-raipur',
  appId: '1:975887914577:web:47ab64c4b2de2f09c5ca70',
  apiKey: 'AIzaSyBT_roVBjlpBR2OxZrtlsGpJLU6bREgrgk',
  authDomain: 'promptwars-raipur.firebaseapp.com',
  messagingSenderId: '975887914577',
};
