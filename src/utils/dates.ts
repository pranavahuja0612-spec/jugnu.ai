const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_NAME =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const pad = (value: number) => String(value).padStart(2, '0');

function build(year: number, month: number, day?: number): string | null {
  if (month < 1 || month > 12) return null;
  if (day === undefined) return `${year}-${pad(month)}`;
  if (day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

const monthNumber = (name = '') => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

interface DatePattern {
  regex: RegExp;
  read: (match: RegExpMatchArray) => string | null;
}

const PATTERNS: DatePattern[] = [
  {
    regex: /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?(?!\d)/,
    read: (m) => build(Number(m[1]), Number(m[2]), Number(m[3])),
  },
  { regex: /^(\d{4})-(\d{2})(?![\d-])/, read: (m) => build(Number(m[1]), Number(m[2])) },
  {
    // Day first (India, UK). Falls back to month first when the day-first reading is impossible.
    regex: /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/,
    read: (m) =>
      build(Number(m[3]), Number(m[2]), Number(m[1])) ?? build(Number(m[3]), Number(m[1]), Number(m[2])),
  },
  {
    regex: new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_NAME}\\b\\.?,?\\s+(\\d{4})\\b`, 'i'),
    read: (m) => build(Number(m[3]), monthNumber(m[2]), Number(m[1])),
  },
  {
    regex: new RegExp(`^${MONTH_NAME}\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i'),
    read: (m) => build(Number(m[3]), monthNumber(m[1]), Number(m[2])),
  },
  {
    regex: new RegExp(`^${MONTH_NAME}\\b\\.?,?\\s+(\\d{4})\\b`, 'i'),
    read: (m) => build(Number(m[2]), monthNumber(m[1])),
  },
];

/** Splits a leading date off a line. Returns the rest untouched so it can be quoted exactly. */
export function splitLeadingDate(line: string): { date: string | null; rest: string } {
  const trimmed = line.trim();
  const start = trimmed.match(/^[[(*_]+/)?.[0].length ?? 0;
  const candidate = trimmed.slice(start);
  for (const { regex, read } of PATTERNS) {
    const match = candidate.match(regex);
    const date = match ? read(match) : null;
    if (match && date) {
      return { date, rest: candidate.slice(match[0].length).replace(/^[\])*_]*\s*[:|,–—-]*\s*/, '') };
    }
  }
  return { date: null, rest: trimmed };
}

/** 2026-03-14 becomes "14 Mar 2026"; 2026-03 becomes "Mar 2026". */
export function formatDate(date: string | null): string {
  if (!date) return 'No date';
  const [year, month, day] = date.split('-');
  const name = MONTHS[Number(month) - 1] ?? '';
  const label = `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
  return day ? `${Number(day)} ${label}` : label;
}

export const monthKey = (date: string | null) => date?.slice(0, 7) ?? null;
