import type { Entry } from '../types';
import { splitLeadingDate } from './dates';
import { classifyLifeArea } from './lexicon';

const MAX_FILE_MB = 15;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
export const MAX_ENTRIES = 5000;
const MAX_ENTRY_CHARS = 1500;
/** How much of the start of a file is enough to judge its format and whether it is readable. */
const SAMPLE_CHARS = 20_000;
export const ACCEPTED_EXTENSIONS = ['.csv', '.txt', '.md', '.ics', '.json'];

type Format = 'csv' | 'ics' | 'json' | 'text';
interface RawEntry {
  date: string | null;
  text: string;
}
export interface ParseResult {
  entries: Entry[];
  warning: string | null;
}

/** All that is needed to number new entries, so a worker never receives the existing ones. */
export interface Numbering {
  count: number;
  highest: number;
}

/** Takes text in pieces of any size. Call end once after the last piece. */
interface ChunkReader {
  push: (chunk: string) => void;
  end: () => void;
}
interface EntryReader extends ChunkReader {
  entries: RawEntry[];
}

const DATE_HEADER = /^(date|day|month|week|period|timestamp|when|start|created)/i;

/** Reads CSV in pieces, including quoted cells with commas, quotes, and line breaks. */
function createCsvReader(onRow: (row: string[]) => void): ChunkReader {
  let row: string[] = [];
  let cell = '';
  let isBlank = true;
  let quoted = false;
  let justClosed = false;

  const append = (text: string) => {
    cell += text;
    if (isBlank && text.trim()) isBlank = false;
  };
  const clearCell = () => {
    cell = '';
    isBlank = true;
  };
  const endCell = () => {
    row.push(cell.trim());
    clearCell();
  };
  const endRow = () => {
    endCell();
    if (row.some(Boolean)) onRow(row);
    row = [];
  };
  const push = (chunk: string) => {
    let index = 0;
    while (index < chunk.length) {
      if (quoted) {
        const close = chunk.indexOf('"', index);
        quoted = close === -1;
        justClosed = !quoted;
        append(chunk.slice(index, quoted ? chunk.length : close));
        index = quoted ? chunk.length : close + 1;
        continue;
      }
      const char = chunk.charAt(index);
      let next = index + 1;
      if (char === '"' && justClosed) {
        // A doubled quote is a literal one, even when the pair is split across two pieces.
        append(char);
        quoted = true;
      } else if (char === '"' && isBlank) {
        clearCell();
        quoted = true;
      } else if (char === ',') endCell();
      else if (char === '\n') endRow();
      else if (char !== '\r') {
        while (next < chunk.length && !',"\r\n'.includes(chunk.charAt(next))) next += 1;
        append(chunk.slice(index, next));
      }
      justClosed = false;
      index = next;
    }
  };
  return { push, end: endRow };
}

function readCsv(content: string): string[][] {
  const rows: string[][] = [];
  const reader = createCsvReader((row) => rows.push(row));
  reader.push(content);
  reader.end();
  return rows;
}

function createCsvParser(): EntryReader {
  const entries: RawEntry[] = [];
  let headers: string[] = [];
  let dateColumn = 0;
  let first: string[] | null = null;

  const addRow = (row: string[]) => {
    const { date } = splitLeadingDate(row[dateColumn] ?? '');
    const text = row
      .map((cell, index) => {
        if (!cell || (date && index === dateColumn)) return '';
        return headers[index] ? `${headers[index]}: ${cell}` : cell;
      })
      .filter(Boolean)
      .join(' · ');
    if (text) entries.push({ date, text });
  };
  /** The first row only counts as a header once a second row exists, so it is held until then. */
  const settleFirst = (row: string[], hasMore: boolean) => {
    if (hasMore && row.every((cell) => !/^[\d₹$.-]/.test(cell))) {
      headers = row.map((cell) => cell.replace(/_/g, ' '));
      dateColumn = Math.max(0, headers.findIndex((header) => DATE_HEADER.test(header)));
    } else addRow(row);
  };

  let rowCount = 0;
  const reader = createCsvReader((row) => {
    rowCount += 1;
    if (rowCount === 1) {
      first = row;
      return;
    }
    if (first) settleFirst(first, true);
    first = null;
    addRow(row);
  });
  const end = () => {
    reader.end();
    if (first) settleFirst(first, false);
  };
  return { entries, push: reader.push, end };
}

function parseIcs(content: string): RawEntry[] {
  const unfolded = content.replace(/\r?\n[ \t]/g, '');
  const unescape = (value: string) => value.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  return unfolded
    .split(/BEGIN:VEVENT/i)
    .slice(1)
    .map((block) => {
      const event = block.split(/END:VEVENT/i)[0] ?? '';
      const field = (name: string) => unescape(event.match(new RegExp(`^${name}[^:\\r\\n]*:(.*)$`, 'im'))?.[1] ?? '');
      const start = field('DTSTART').match(/^(\d{4})(\d{2})(\d{2})/);
      return {
        date: start ? `${start[1]}-${start[2]}-${start[3]}` : null,
        text: [field('SUMMARY'), field('DESCRIPTION')].filter(Boolean).join(' · '),
      };
    });
}

function describeJson(value: unknown): RawEntry {
  if (typeof value !== 'object' || value === null) {
    const { date, rest } = splitLeadingDate(String(value ?? ''));
    return { date, text: rest };
  }
  let date: string | null = null;
  const parts: string[] = [];
  for (const [key, field] of Object.entries(value)) {
    if (field === null || field === '') continue;
    const found: string | null = date === null && DATE_HEADER.test(key) ? splitLeadingDate(String(field)).date : null;
    if (found) date = found;
    else {
      const shown = typeof field === 'object' ? JSON.stringify(field) : String(field);
      parts.push(/^(text|note|notes|entry|content|description|summary|title)$/i.test(key) ? shown : `${key}: ${shown}`);
    }
  }
  return { date, text: parts.join(' · ') };
}

/** Keys that can tamper with JavaScript objects. They are dropped at every depth of an uploaded file. */
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const dropUnsafeKeys = (key: string, value: unknown) => (UNSAFE_KEYS.has(key) ? undefined : value);

function parseJson(content: string): RawEntry[] {
  const data: unknown = JSON.parse(content, dropUnsafeKeys);
  if (Array.isArray(data)) return data.map(describeJson);
  if (typeof data === 'object' && data !== null) {
    const list = Object.values(data).find(Array.isArray);
    if (list) return list.map(describeJson);
  }
  return [describeJson(data)];
}

/** New entries start at a date, a bullet, or after a blank line. Headings can set the date. */
function createTextParser(): EntryReader {
  const entries: RawEntry[] = [];
  let headingDate: string | null = null;
  let startNew = true;
  let unfinished = '';

  const addLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line || /^[-=*_]{3,}$/.test(line)) {
      startNew = true;
      return;
    }
    const isHeading = /^#{1,6}\s/.test(line);
    const isBullet = /^([-*•]|\d{1,2}[.)])\s+/.test(line);
    const body = line.replace(/^(#{1,6}|[-*•]|\d{1,2}[.)])\s+/, '');
    const { date, rest } = splitLeadingDate(body);
    if (isHeading) {
      headingDate = date;
      if (rest && date) entries.push({ date, text: rest });
      startNew = true;
      return;
    }
    if (date && !rest) {
      headingDate = date;
      startNew = true;
      return;
    }
    const previous = entries.at(-1);
    if (date || isBullet || startNew || !previous) entries.push({ date: date ?? headingDate, text: rest });
    else if (previous.text.length < MAX_ENTRY_CHARS) previous.text = `${previous.text} ${rest}`;
    startNew = false;
  };
  const push = (chunk: string) => {
    const lastBreak = chunk.lastIndexOf('\n');
    if (lastBreak === -1) {
      unfinished += chunk;
      return;
    }
    const lines = (unfinished + chunk.slice(0, lastBreak)).split('\n');
    unfinished = chunk.slice(lastBreak + 1);
    lines.forEach(addLine);
  };
  return { entries, push, end: () => addLine(unfinished) };
}

function formatFromName(fileName: string): Format | null {
  const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  if (extension === '.csv') return 'csv';
  if (extension === '.ics') return 'ics';
  if (extension === '.json') return 'json';
  if (extension === '.md' || extension === '.txt') return 'text';
  return null;
}

function detectFormat(content: string, fileName: string): Format {
  const named = formatFromName(fileName);
  if (named) return named;

  const sample = content.slice(0, SAMPLE_CHARS).trim();
  if (/^BEGIN:VCALENDAR/i.test(sample)) return 'ics';
  if (/^[[{]/.test(sample)) {
    try {
      JSON.parse(content);
      return 'json';
    } catch {
      return 'text';
    }
  }
  const rows = readCsv(sample);
  // The sample can end in the middle of a row, so that row says nothing about the width.
  if (content.length > SAMPLE_CHARS) rows.pop();
  const width = rows[0]?.length ?? 0;
  const looksTabular =
    rows.length > 1 && width > 1 && rows.every((row) => row.length === width) && rows[0]?.every((cell) => cell.length < 30);
  return looksTabular ? 'csv' : 'text';
}

const PARSERS: Record<'ics' | 'json', (content: string) => RawEntry[]> = { ics: parseIcs, json: parseJson };

export const numberingOf = (existing: Entry[]): Numbering => ({
  count: existing.length,
  highest: existing.reduce((max, entry) => Math.max(max, Number(entry.id.slice(1))), 0),
});

/** Numbers and trims raw entries. With stoppedEarly the full total is unknown, so the warning does not claim one. */
function toResult(raw: RawEntry[], source: string, { count, highest }: Numbering, stoppedEarly = false): ParseResult {
  const room = Math.max(0, MAX_ENTRIES - count);
  const entries = raw.slice(0, room).map((entry, index): Entry => {
    const text = entry.text.trim().slice(0, MAX_ENTRY_CHARS);
    return {
      id: `E${highest + 1 + index}`,
      date: entry.date,
      text,
      source,
      lifeArea: classifyLifeArea(text),
      isPrivate: false,
    };
  });
  if (raw.length === 0) return { entries, warning: `${source}: no readable entries found. Try one note per line.` };
  if (raw.length <= room) return { entries, warning: null };
  const added = stoppedEarly
    ? `${room === 0 ? 'no' : `only the first ${room}`} entries were added`
    : `only ${room} of ${raw.length} entries were added`;
  return { entries, warning: `${source}: ${added}. The limit is ${MAX_ENTRIES}.` };
}

function parseWhole(content: string, source: string, numbering: Numbering): ParseResult {
  try {
    const clean = content.replace(/^\uFEFF/, '');
    const format = detectFormat(clean, source);
    if (format === 'ics' || format === 'json') {
      return toResult(PARSERS[format](clean).filter((entry) => entry.text.trim()), source, numbering);
    }
    const parser = format === 'csv' ? createCsvParser() : createTextParser();
    parser.push(clean);
    parser.end();
    return toResult(parser.entries, source, numbering);
  } catch {
    return { entries: [], warning: `${source}: this file could not be read. Check that it is a valid export, or paste the text instead.` };
  }
}

/** Turns any supported content into entries. Never throws: problems come back as a warning. */
export function parseContent(content: string, source: string, existing: Entry[] = []): ParseResult {
  return parseWhole(content, source, numberingOf(existing));
}

/** Streams a file as text. One decoder spans every chunk, so a split ₹ or Hindi letter stays whole. */
async function* readChunks(file: File): AsyncGenerator<string> {
  if (typeof file.stream !== 'function') {
    yield await file.text();
    return;
  }
  const reader = file.stream().getReader();
  const decoder = new TextDecoder();
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      yield decoder.decode(part.value, { stream: true });
    }
    yield decoder.decode();
  } finally {
    await reader.cancel();
  }
}

/** Joins the first chunks until there is enough text to judge. Yields nothing for a blank file. */
async function* withSampleFirst(chunks: AsyncGenerator<string>): AsyncGenerator<string> {
  let sample = '';
  let sampled = false;
  for await (const chunk of chunks) {
    if (sampled) yield chunk;
    else {
      sample = (sample + chunk).trimStart();
      sampled = sample.length >= SAMPLE_CHARS;
      if (sampled) yield sample;
    }
  }
  if (!sampled && sample) yield sample;
}

/**
 * Reads and parses a file in chunks. Text and CSV stop as soon as the entry limit is passed.
 * Runs inside the worker, or directly when there is none. Never rejects.
 */
export async function parseFile(file: File, numbering: Numbering): Promise<ParseResult> {
  const source = file.name;
  const format = formatFromName(source);
  const parser = format === 'csv' ? createCsvParser() : format === 'text' ? createTextParser() : null;
  const pieces: string[] = [];
  let isFirst = true;
  try {
    for await (const chunk of withSampleFirst(readChunks(file))) {
      if (isFirst && isGibberish(chunk.slice(0, SAMPLE_CHARS))) {
        return {
          entries: [],
          warning: `${source}: I can’t make sense of that text. Try a few plain notes with dates, or open a sample.`,
        };
      }
      isFirst = false;
      if (!parser) {
        pieces.push(chunk);
        continue;
      }
      parser.push(chunk);
      if (numbering.count + parser.entries.length > MAX_ENTRIES) {
        return toResult(parser.entries, source, numbering, true);
      }
    }
    if (isFirst) return { entries: [], warning: `${source}: this file is empty. Add a few notes to it, or open a sample.` };
    if (!parser) return parseWhole(pieces.join(''), source, numbering);
    parser.end();
    return toResult(parser.entries, source, numbering);
  } catch {
    return { entries: [], warning: `${source}: this file could not be opened. Try saving it again.` };
  }
}

/** Explains why a file cannot be used, or returns null when it is fine. */
export function checkFile(name: string, size: number): string | null {
  if (!ACCEPTED_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension))) {
    return `${name}: this file type is not supported. Use ${ACCEPTED_EXTENSIONS.join(', ')}.`;
  }
  if (size > MAX_FILE_BYTES) return `${name}: this file is over ${MAX_FILE_MB} MB. Export a shorter date range.`;
  return null;
}

/** True when most Latin-script words look like keyboard mashing. */
export function isGibberish(text: string): boolean {
  const words = text.match(/\p{L}{3,}/gu) ?? [];
  const latin = words.filter((word) => /^[a-z]+$/i.test(word));
  if (latin.length === 0) return words.length === 0 && !/\d/.test(text);
  const mashed = latin.filter(
    (word) =>
      !/[aeiouy]/i.test(word) || /[bcdfghjklmnpqrstvwxz]{5,}|(.)\1{3,}|asdf|sdfg|qwer|zxcv|hjkl/i.test(word),
  );
  return mashed.length / latin.length > 0.5;
}
