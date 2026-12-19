import type { FirebaseOptions } from 'firebase/app';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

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
