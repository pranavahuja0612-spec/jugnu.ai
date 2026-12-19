import type { Entry } from '../types';
import { splitLeadingDate } from './dates';
import { classifyLifeArea } from './lexicon';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_ENTRIES = 300;
const MAX_ENTRY_CHARS = 1500;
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

const DATE_HEADER = /^(date|day|month|week|period|timestamp|when|start|created)/i;

/** Reads CSV, including quoted cells with commas, quotes, and line breaks. */
export function readCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < content.length; i += 1) {
    const char = content[i];
    if (quoted) {
      if (char === '"' && content[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (char === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }
  endRow();
  return rows;
}

function parseCsv(content: string): RawEntry[] {
  const rows = readCsv(content);
  const first = rows[0] ?? [];
  const hasHeader = rows.length > 1 && first.every((cell) => !/^[\d₹$.-]/.test(cell));
  const headers = hasHeader ? first.map((cell) => cell.replace(/_/g, ' ')) : [];
  const named = headers.findIndex((header) => DATE_HEADER.test(header));
  const dateColumn = named === -1 ? 0 : named;

  return (hasHeader ? rows.slice(1) : rows).map((row) => {
    const { date } = splitLeadingDate(row[dateColumn] ?? '');
    const text = row
      .map((cell, index) => {
        if (!cell || (date && index === dateColumn)) return '';
        return headers[index] ? `${headers[index]}: ${cell}` : cell;
      })
      .filter(Boolean)
      .join(' · ');
    return { date, text };
  });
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

function parseJson(content: string): RawEntry[] {
  const data: unknown = JSON.parse(content);
  if (Array.isArray(data)) return data.map(describeJson);
  if (typeof data === 'object' && data !== null) {
    const list = Object.values(data).find(Array.isArray);
    if (list) return list.map(describeJson);
  }
  return [describeJson(data)];
}

/** New entries start at a date, a bullet, or after a blank line. Headings can set the date. */
function parseText(content: string): RawEntry[] {
  const entries: RawEntry[] = [];
  let headingDate: string | null = null;
  let startNew = true;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^[-=*_]{3,}$/.test(line)) {
      startNew = true;
      continue;
    }
    const isHeading = /^#{1,6}\s/.test(line);
    const isBullet = /^([-*•]|\d{1,2}[.)])\s+/.test(line);
    const body = line.replace(/^(#{1,6}|[-*•]|\d{1,2}[.)])\s+/, '');
    const { date, rest } = splitLeadingDate(body);
    if (isHeading) {
      headingDate = date;
      if (rest && date) entries.push({ date, text: rest });
      startNew = true;
      continue;
    }
    if (date && !rest) {
      headingDate = date;
      startNew = true;
      continue;
    }
    const previous = entries.at(-1);
    if (date || isBullet || startNew || !previous) entries.push({ date: date ?? headingDate, text: rest });
    else previous.text = `${previous.text} ${rest}`;
    startNew = false;
  }
  return entries;
}

export function detectFormat(content: string, fileName = ''): Format {
  const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  if (extension === '.csv') return 'csv';
  if (extension === '.ics') return 'ics';
  if (extension === '.json') return 'json';
  if (extension === '.md' || extension === '.txt') return 'text';

  const trimmed = content.trim();
  if (/^BEGIN:VCALENDAR/i.test(trimmed)) return 'ics';
  if (/^[[{]/.test(trimmed)) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      return 'text';
    }
  }
  const rows = readCsv(trimmed);
  const width = rows[0]?.length ?? 0;
  const looksTabular =
    rows.length > 1 && width > 1 && rows.every((row) => row.length === width) && rows[0]?.every((cell) => cell.length < 30);
  return looksTabular ? 'csv' : 'text';
}

const PARSERS: Record<Format, (content: string) => RawEntry[]> = {
  csv: parseCsv,
  ics: parseIcs,
  json: parseJson,
  text: parseText,
};

/** Turns any supported content into entries. Never throws: problems come back as a warning. */
export function parseContent(content: string, source: string, existing: Entry[] = []): ParseResult {
  const nextNumber = existing.reduce((max, entry) => Math.max(max, Number(entry.id.slice(1))), 0) + 1;
  try {
    const clean = content.replace(/^\uFEFF/, '');
    const raw = PARSERS[detectFormat(clean, source)](clean).filter((entry) => entry.text.trim());
    const room = Math.max(0, MAX_ENTRIES - existing.length);
    const entries = raw.slice(0, room).map((entry, index): Entry => {
      const text = entry.text.trim().slice(0, MAX_ENTRY_CHARS);
      return {
        id: `E${nextNumber + index}`,
        date: entry.date,
        text,
        source,
        lifeArea: classifyLifeArea(text),
        isPrivate: false,
      };
    });
    if (raw.length === 0) return { entries, warning: `${source}: no readable entries found. Try one note per line.` };
    if (raw.length > room) {
      return { entries, warning: `${source}: only ${room} of ${raw.length} entries were added. The limit is ${MAX_ENTRIES}.` };
    }
    return { entries, warning: null };
  } catch {
    return { entries: [], warning: `${source}: this file could not be read. Check that it is a valid export, or paste the text instead.` };
  }
}

/** Explains why a file cannot be used, or returns null when it is fine. */
export function checkFile(name: string, size: number): string | null {
  if (!ACCEPTED_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension))) {
    return `${name}: this file type is not supported. Use ${ACCEPTED_EXTENSIONS.join(', ')}.`;
  }
  if (size > MAX_FILE_BYTES) return `${name}: this file is over 2 MB. Export a shorter date range.`;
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
