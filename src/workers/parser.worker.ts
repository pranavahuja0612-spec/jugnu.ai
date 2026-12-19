import { parseFile, type Numbering, type ParseResult } from '../utils/parser';

/** What the page sends to the worker. */
export interface ParseJob {
  file: File;
  numbering: Numbering;
}
/** The worker says when it has started, then sends the result. */
export type WorkerReply = { type: 'ready' } | { type: 'done'; result: ParseResult };

const reply = (message: WorkerReply) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<ParseJob>) => {
  reply({ type: 'done', result: await parseFile(data.file, data.numbering) });
};
reply({ type: 'ready' });
