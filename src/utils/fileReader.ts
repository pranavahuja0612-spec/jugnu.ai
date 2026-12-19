import type { Entry } from '../types';
import type { ParseJob, WorkerReply } from '../workers/parser.worker';
import { numberingOf, parseFile, type ParseResult } from './parser';

/** A worker that has not started by now never will, for example when the browser blocks it. */
const START_TIMEOUT_MS = 2_000;

/** Runs one job in a fresh worker, and always ends that worker afterwards. */
async function parseInWorker(job: ParseJob): Promise<ParseResult> {
  const worker = new Worker(new URL('../workers/parser.worker.ts', import.meta.url), { type: 'module' });
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<ParseResult>((resolve, reject) => {
      startTimer = setTimeout(() => reject(new Error('The file worker did not start.')), START_TIMEOUT_MS);
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        // Only starting up is timed, so a large file can take as long as it needs.
        clearTimeout(startTimer);
        if (data.type === 'done') resolve(data.result);
      };
      worker.onerror = () => reject(new Error('The file worker failed.'));
      worker.onmessageerror = () => reject(new Error('The file worker sent an unreadable reply.'));
      worker.postMessage(job);
    });
  } finally {
    clearTimeout(startTimer);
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
