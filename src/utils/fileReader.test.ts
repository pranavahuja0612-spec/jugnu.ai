import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ParseJob, WorkerReply } from '../workers/parser.worker';
import { readFile } from './fileReader';
import { MAX_ENTRIES, parseContent, parseFile } from './parser';

/** A file whose stream hands out a fixed number of bytes at a time. */
function chunkedFile(content: string, name: string, chunkBytes: number): File {
  const file = new File([content], name);
  const bytes = new TextEncoder().encode(content);
  let offset = 0;
  file.stream = () =>
    new ReadableStream({
      pull(controller) {
        if (offset >= bytes.length) {
          controller.close();
          return;
        }
        controller.enqueue(bytes.slice(offset, offset + chunkBytes));
        offset += chunkBytes;
      },
    });
  return file;
}

afterEach(() => vi.unstubAllGlobals());

describe('readFile without a worker', () => {
  it.each([1, 2, 5])('gives the same result as one read when chunks are %i bytes', async (chunkBytes) => {
    const csv = 'date,note\r\n2026-02-01,"Paid ₹500, said ""enough"""\r\n2026-02-02,आज अच्छा दिन था\r\n';
    const text = '# 2026-03-01\r\nPaid ₹500 to a friend\r\nand felt good\r\n\r\n- आज मैं खुश था\r\n2026-03-04 Rested';
    for (const [content, name] of [[csv, 'log.csv'], [text, 'notes.txt']] as const) {
      const result = await readFile(chunkedFile(content, name, chunkBytes), []);
      expect(result).toEqual(parseContent(content, name));
      expect(result.entries.map((entry) => entry.text).join()).toMatch(/₹500.*आज/);
    }
  });

  it('continues IDs from existing entries', async () => {
    const existing = parseContent('2026-01-01 One\n2026-01-02 Two', 'a.txt').entries;
    const { entries } = await readFile(new File(['2026-01-03 Three'], 'b.txt'), existing);
    expect(entries[0]?.id).toBe('E3');
  });

  it('stops a large CSV at the entry limit and says so', async () => {
    const row = `2026-02-01,"Walked with my sister, ${'then we talked for a while '.repeat(4)}"\n`;
    const file = new File(['date,note\n', row.repeat(60_000)], 'big.csv');
    expect(file.size).toBeGreaterThan(5 * 1024 * 1024);
    const { entries, warning } = await readFile(file, []);
    expect(entries).toHaveLength(MAX_ENTRIES);
    expect(warning).toBe(`big.csv: only the first ${MAX_ENTRIES} entries were added. The limit is ${MAX_ENTRIES}.`);
  }, 5000);

  it('counts what is already there towards the limit', async () => {
    const existing = parseContent('2026-01-01 Walked home\n'.repeat(MAX_ENTRIES), 'a.txt').entries;
    const { entries, warning } = await readFile(new File(['2026-01-03 Slept well'], 'b.txt'), existing);
    expect(entries).toEqual([]);
    expect(warning).toContain('only 0 of 1 entries were added');
  });

  it.each([
    ['broken.json', '{"date": ', 'could not be read'],
    ['blank.txt', ' \n\n ', 'is empty'],
    ['mash.txt', 'asdfgh qwrtzx sdfghj', 'make sense'],
  ])('returns a warning and no entries for %s', async (name, content, message) => {
    const { entries, warning } = await readFile(new File([content], name), []);
    expect(entries).toEqual([]);
    expect(warning).toContain(`${name}: `);
    expect(warning).toContain(message);
  });

  it('returns a warning when the file cannot be opened', async () => {
    const file = new File(['2026-01-03 Three'], 'gone.txt');
    file.stream = () => {
      throw new Error('NotReadableError');
    };
    expect(await readFile(file, [])).toMatchObject({ entries: [], warning: expect.stringContaining('could not be opened') });
  });
});

describe('readFile with a worker', () => {
  const terminate = vi.fn();
  const jobs: ParseJob[] = [];

  function stubWorker(reply: (worker: FakeWorker, job: ParseJob) => void) {
    terminate.mockClear();
    jobs.length = 0;
    vi.stubGlobal(
      'Worker',
      class extends FakeWorker {
        postMessage(job: ParseJob) {
          jobs.push(job);
          reply(this, job);
        }
      },
    );
  }
  class FakeWorker {
    onmessage: ((event: { data: WorkerReply }) => void) | null = null;
    onerror: (() => void) | null = null;
    onmessageerror: (() => void) | null = null;
    terminate = terminate;
  }

  it('sends only the file and numbering, then ends the worker', async () => {
    stubWorker((worker, { file, numbering }) => {
      void parseFile(file, numbering).then((result) => {
        worker.onmessage?.({ data: { type: 'ready' } });
        worker.onmessage?.({ data: { type: 'done', result } });
      });
    });
    const existing = parseContent('2026-01-01 One', 'a.txt').entries;
    const { entries } = await readFile(new File(['2026-01-03 Three'], 'b.txt'), existing);
    expect(entries[0]?.id).toBe('E2');
    expect(jobs[0]?.numbering).toEqual({ count: 1, highest: 1 });
    expect(terminate).toHaveBeenCalledOnce();
  });

  it.each(['onerror', 'onmessageerror'] as const)('parses directly after %s', async (event) => {
    stubWorker((worker) => worker[event]?.());
    const { entries } = await readFile(new File(['2026-01-03 Three'], 'b.txt'), []);
    expect(entries).toHaveLength(1);
    expect(terminate).toHaveBeenCalledOnce();
  });

  it('parses directly when the worker never starts', async () => {
    stubWorker(() => undefined);
    const { entries } = await readFile(new File(['2026-01-03 Three'], 'b.txt'), []);
    expect(entries).toHaveLength(1);
    expect(terminate).toHaveBeenCalledOnce();
  });

  it('parses directly when the browser refuses to create a worker', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('blocked');
        }
      },
    );
    expect((await readFile(new File(['2026-01-03 Three'], 'b.txt'), [])).entries).toHaveLength(1);
  });
});
