import type { Entry } from '../types';
import type { ParseJob } from '../workers/parser.worker';
import { numberingOf, parseFile, type ParseResult } from './parser';

/** Runs one job in a fresh worker, and always ends that worker afterwards. */
async function parseInWorker(job: ParseJob): Promise<ParseResult> {
  const worker = new Worker(new URL('../workers/parser.worker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise<ParseResult>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<ParseResult>) => resolve(data);
      worker.onerror = () => reject(new Error('The file worker failed.'));
      worker.onmessageerror = () => reject(new Error('The file worker sent an unreadable reply.'));
      worker.postMessage(job);
    });
  } finally {
    worker.terminate();
  }
}

/** Turns a file into entries off the main thread when it can. Never rejects: problems come back as a warning. */
export async function readFile(file: File, existing: Entry[]): Promise<ParseResult> {
  const numbering = numberingOf(existing);
  if (typeof Worker !== 'undefined') {
    try {
      return await parseInWorker({ file, numbering });
    } catch {
      // The worker could not start or crashed, so parse here instead.
    }
  }
  return parseFile(file, numbering);
}
