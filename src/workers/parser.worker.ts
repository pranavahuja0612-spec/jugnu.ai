import { parseFile, type Numbering } from '../utils/parser';

/** What the page sends to the worker. The reply is a ParseResult. */
export interface ParseJob {
  file: File;
  numbering: Numbering;
}

self.onmessage = async ({ data }: MessageEvent<ParseJob>) => {
  self.postMessage(await parseFile(data.file, data.numbering));
};
