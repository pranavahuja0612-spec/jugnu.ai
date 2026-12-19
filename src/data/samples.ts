import type { Entry } from '../types';
import { parseContent } from '../utils/parser';

interface SampleFile {
  name: string;
  content: string;
}
export type SampleId = 'rich' | 'thin';
export const SAMPLE_NAMES: Record<SampleId, string> = { rich: 'Rich Year', thin: 'Thin Evidence' };

const RICH_FILES: SampleFile[] = [
  {
    name: 'journal.md',
    content: `2026-01-06 Quit the agency on Friday. Scared and lighter at the same time. Meera brought samosas and said I looked like myself again.
2026-02-18 Worked through the weekend again. Skipped badminton for the third week.
2026-03-22 Sleeping five hours. Snapped at Papa over nothing.
2026-04-19 Burnout. The doctor said exhaustion and anxiety, and told me to take two weeks off. I took three days.
2026-05-30 Long walk with Meera by the lake. First evening in months I did not think about churn.
2026-07-11 Income drop: the Bluebird retainer ended, so I am down from ₹1,40,000 to ₹45,000 a month. I have not told my family.
2026-08-15 Back at badminton. Slept eight hours and fixed the sync bug in one morning.
2026-09-20 Meera introduced me to her cousin's shop. He became customer number ten.
2026-10-25 No laptop on Sunday. Cooked with Papa and laughed a lot.
2026-12-05 I keep writing about work. I almost never write about what I want next.`,
  },
  {
    name: 'monthly.csv',
    content: `month,hours_worked,expenses_inr,days_off
2026-01,168,18500,6
2026-02,212,24200,3
2026-03,246,31800,1
2026-04,251,29400,3
2026-05,182,21000,6
2026-06,205,26500,4
2026-07,228,22100,3
2026-08,164,17800,8
2026-09,171,18200,7
2026-10,166,19600,8
2026-11,218,34900,2`,
  },
  {
    name: 'project-log.txt',
    content: `2026-01-20 Started Khaata, a ledger app for small shops. Goal: 50 paying shops by June.
2026-03-28 Shipped v1 two weeks late after rebuilding onboarding twice.
2026-06-14 Missed the 50-shop goal. Four paying shops. Talked to only three shop owners before building.
2026-07-25 Cut nine features. Kept the ledger and the reminder message.
2026-09-28 Ten paying shops. Eight came from personal introductions.
2026-11-16 Started a second product before finishing billing for the first.`,
  },
];

const THIN_FILES: SampleFile[] = [
  {
    name: 'team-retro.txt',
    content: `2026-02-10 Kickoff went fine. Some confusion about who owns testing.
2026-05-22 Release slipped by a week.
2026-08-14 Good demo. Client happy.
2026-11-03 Testing was late again.`,
  },
];

/** The burnout and income entries in the founder sample start locked. */
const PRE_LOCKED = /^(Burnout\.|Income drop:)/;

export function loadSample(id: SampleId): Entry[] {
  return (id === 'rich' ? RICH_FILES : THIN_FILES).reduce<Entry[]>((entries, file) => {
    const added = parseContent(file.content, file.name, entries).entries;
    return [...entries, ...added.map((entry) => ({ ...entry, isPrivate: PRE_LOCKED.test(entry.text) }))];
  }, []);
}

const fingerprint = (entries: Entry[]) => entries.map((entry) => `${entry.id}${entry.text}`).join('|');
const FINGERPRINTS: Record<SampleId, string> = {
  rich: fingerprint(loadSample('rich')),
  thin: fingerprint(loadSample('thin')),
};

/** Recognises an untouched sample, whatever its lock state. */
export function identifySample(entries: Entry[]): SampleId | null {
  const current = fingerprint(entries);
  if (current === FINGERPRINTS.rich) return 'rich';
  return current === FINGERPRINTS.thin ? 'thin' : null;
}
