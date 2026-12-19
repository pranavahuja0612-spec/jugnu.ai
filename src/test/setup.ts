import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

/** Imported by browser-style tests only, so the plain unit tests stay in the fast node environment. */
afterEach(cleanup);
