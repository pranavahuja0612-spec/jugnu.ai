import { describe, expect, it } from 'vitest';
import { checkFile, isGibberish, MAX_FILE_BYTES, parseContent } from './parser';

describe('parseContent', () => {
  it('reads dated text lines', () => {
    const { entries, warning } = parseContent('2026-01-06 Quit the agency.\n2026-03-22 Slept five hours.', 'notes.txt');
    expect(warning).toBeNull();
    expect(entries).toMatchObject([
      { id: 'E1', date: '2026-01-06', text: 'Quit the agency.', source: 'notes.txt', isPrivate: false },
      { id: 'E2', date: '2026-03-22', text: 'Slept five hours.' },
    ]);
  });

  it('reads quoted CSV cells under a header row', () => {
    const csv = 'date,note\n2026-02-01,"Long day, said ""enough"""\n2026-02-02,Rested';
    const { entries } = parseContent(csv, 'log.csv');
    expect(entries.map(({ date, text }) => ({ date, text }))).toEqual([
      { date: '2026-02-01', text: 'note: Long day, said "enough"' },
      { date: '2026-02-02', text: 'note: Rested' },
    ]);
  });

  it('reads ICS events', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'DTSTART;TZID=Asia/Kolkata:20260504T090000',
      'SUMMARY:Lunch\\, then a walk',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    expect(parseContent(ics, 'calendar.ics').entries).toMatchObject([
      { date: '2026-05-04', text: 'Lunch, then a walk' },
    ]);
  });

  it('reads a JSON list', () => {
    const json = JSON.stringify([{ date: '2026-06-14', note: 'Missed the goal', mood: 2 }]);
    expect(parseContent(json, 'export.json').entries).toMatchObject([
      { date: '2026-06-14', text: 'Missed the goal · mood: 2' },
    ]);
  });

  it.each(['__proto__', 'constructor', 'prototype'])('ignores %s keys in JSON at every depth', (key) => {
    const planted = `"${key}": {"isPrivate": true, "note": "planted"}`;
    const json = `{${planted}, "notes": [{${planted}, "date": "2026-06-14", "note": "Missed the goal", "extra": {${planted}, "mood": 2}}]}`;
    expect(parseContent(json, 'export.json').entries).toMatchObject([
      { date: '2026-06-14', text: 'Missed the goal · extra: {"mood":2}', isPrivate: false },
    ]);
    expect(parseContent(`{"${key}": [{"note": "planted"}]}`, 'export.json').entries).toEqual([]);
    expect('isPrivate' in {}).toBe(false);
  });

  it('returns a warning for malformed JSON instead of throwing', () => {
    const { entries, warning } = parseContent('{"date": ', 'broken.json');
    expect(entries).toEqual([]);
    expect(warning).toContain('broken.json');
  });

  it('continues IDs from existing entries', () => {
    const existing = parseContent('2026-01-01 One\n2026-01-02 Two', 'a.txt').entries;
    expect(parseContent('2026-01-03 Three', 'b.txt', existing).entries[0]?.id).toBe('E3');
  });
});

describe('checkFile', () => {
  it('accepts a supported file at the size limit', () => {
    expect(checkFile('Year.CSV', MAX_FILE_BYTES)).toBeNull();
  });

  it('rejects unsupported types and files over 15 MB', () => {
    expect(checkFile('photo.png', 10)).toContain('not supported');
    expect(checkFile('year.txt', MAX_FILE_BYTES + 1)).toContain('over 15 MB');
  });
});

describe('isGibberish', () => {
  it('tells keyboard mashing from a normal sentence', () => {
    expect(isGibberish('asdfgh qwrtzx sdfghj')).toBe(true);
    expect(isGibberish('I went for a long walk with my sister today.')).toBe(false);
  });
});
