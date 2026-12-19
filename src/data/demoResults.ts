import type { AnswerDraft, EvidenceRef, InsightDraft, PlanDraft, ReflectionDraft } from '../services/schemas';
import type { SampleId } from '../utils/labels';

/** Hand-written demo results for the two samples. Always labelled "Demo" on screen. */
interface DemoInsight extends InsightDraft {
  storyHeading: string;
  story: string;
  plan: Omit<PlanDraft['actions'][number], 'insightId'>;
}
interface DemoReflection {
  insights: DemoInsight[];
  admissions: ReflectionDraft['admissions'];
}

const cite = (entryId: string, quote: string): EvidenceRef => ({ entryId, quote });

export const STARTER_QUESTIONS = [
  'Which months drained me most, and why?',
  'Who or what lifted my mood?',
  'What am I not seeing?',
] as const;

export const DEMO_REFLECTIONS: Record<SampleId, DemoReflection> = {
  rich: {
    insights: [
      {
        kind: 'pattern',
        title: 'Long months cost you sleep, sport, and patience',
        finding:
          'February and March ran to 212 and 246 hours. In those same months you skipped badminton, slept five hours, and snapped at Papa.',
        lifeArea: 'physical',
        confidence: 'strong',
        evidence: [
          cite('E2', 'Skipped badminton for the third week.'),
          cite('E3', 'Sleeping five hours. Snapped at Papa over nothing.'),
          cite('E12', 'hours worked: 212'),
          cite('E13', 'hours worked: 246'),
        ],
        storyHeading: 'What the long months cost',
        story:
          'My longest months took more than hours. In February and March I gave up badminton, then sleep, then some of my patience.',
        plan: {
          type: 'stop',
          action: 'Stop any month from passing 200 working hours',
          firstStep: 'Add up last week’s hours and set a weekly cap of 45.',
          quarter: 'Q1',
        },
      },
      {
        kind: 'pattern',
        title: 'Meera and Papa are in your lighter entries',
        finding:
          'Meera appears in 3 of 27 entries, and each one records relief or progress. Cooking with Papa in October reads the same way.',
        lifeArea: 'people',
        confidence: 'strong',
        evidence: [
          cite('E1', 'Meera brought samosas and said I looked like myself again.'),
          cite('E5', 'Long walk with Meera by the lake.'),
          cite('E9', 'Cooked with Papa and laughed a lot.'),
        ],
        storyHeading: 'The people in the light',
        story:
          'The lighter days had people in them. Meera brought samosas the week I quit, and walked by the lake with me in May. In October, Papa and I cooked and laughed.',
        plan: {
          type: 'protect',
          action: 'Protect one laptop-free Sunday each month',
          firstStep: 'Pick January’s Sunday and tell Papa and Meera.',
          quarter: 'Q1',
        },
      },
      {
        kind: 'pattern',
        title: 'Shops came through people, not features',
        finding: 'Eight of your first ten paying shops came from personal introductions. One was Meera’s cousin.',
        lifeArea: 'work',
        confidence: 'moderate',
        evidence: [
          cite('E8', 'Meera introduced me to her cousin’s shop.'),
          cite('E26', 'Eight came from personal introductions.'),
        ],
        storyHeading: 'Ten shops, mostly by word of mouth',
        story: 'Khaata grew through people. Eight of the first ten paying shops came from someone introducing me.',
        plan: {
          type: 'start',
          action: 'Start asking every happy shop for one introduction',
          firstStep: 'Message two current shop owners this week.',
          quarter: 'Q1',
        },
      },
      {
        kind: 'turning_point',
        title: 'In July, you cut instead of adding',
        finding:
          'Khaata had four paying shops in June. You cut nine features in July. The timing fits later growth, but the log does not prove the cut caused it.',
        lifeArea: 'work',
        confidence: 'moderate',
        evidence: [
          cite('E24', 'Missed the 50-shop goal. Four paying shops.'),
          cite('E25', 'Cut nine features. Kept the ledger and the reminder message.'),
        ],
        storyHeading: 'The July cut',
        story:
          'In June I had four paying shops and a missed goal. In July I cut nine features and kept the ledger and the reminder message.',
        plan: {
          type: 'protect',
          action: 'Protect the small product: one in, one out',
          firstStep: 'Write down the two features you will never cut.',
          quarter: 'Q2',
        },
      },
      {
        kind: 'turning_point',
        title: 'April was when you had to slow down',
        finding:
          'You were told to take two weeks off and took three days. Working hours then fell from 251 in April to 182 in May.',
        lifeArea: 'mental',
        confidence: 'strong',
        evidence: [
          cite('E4', 'told me to take two weeks off. I took three days.'),
          cite('E14', 'hours worked: 251'),
          cite('E15', 'hours worked: 182'),
        ],
        storyHeading: 'April, slower',
        story: 'April was when I had to slow down. I was told to take two weeks off, and I took three days.',
        plan: {
          type: 'protect',
          action: 'Protect two real weeks off, booked in advance',
          firstStep: 'Block the dates now, before the calendar fills.',
          quarter: 'Q2',
        },
      },
      {
        kind: 'turning_point',
        title: 'Losing Bluebird changed your money picture',
        finding:
          'When the retainer ended, you recorded a fall from ₹1,40,000 to ₹45,000 a month. You also wrote that your family does not know.',
        lifeArea: 'money',
        confidence: 'thin',
        evidence: [cite('E6', 'the Bluebird retainer ended, so I am down from ₹1,40,000 to ₹45,000 a month.')],
        storyHeading: 'When the retainer ended',
        story: 'In July a retainer ended and my income fell sharply.',
        plan: {
          type: 'start',
          action: 'Start a monthly money check with someone you trust',
          firstStep: 'Choose one person to tell first.',
          quarter: 'Q1',
        },
      },
      {
        kind: 'blind_spot',
        title: 'November may be the old pattern returning',
        finding:
          'You logged 218 hours and two days off, and began a second product before billing for the first was done. It may be worth a look before January.',
        lifeArea: 'growth',
        confidence: 'moderate',
        evidence: [
          cite('E21', 'hours worked: 218'),
          cite('E27', 'Started a second product before finishing billing for the first.'),
        ],
        storyHeading: 'A familiar November',
        story:
          'In November I started a second product before finishing billing for the first. I want to notice that sooner next time.',
        plan: {
          type: 'stop',
          action: 'Pause the second product until billing ships',
          firstStep: 'List what is left to finish billing.',
          quarter: 'Q1',
        },
      },
      {
        kind: 'blind_spot',
        title: 'You rarely write about what you want',
        finding: 'You noticed this yourself in December. It is one entry, so treat it as a question to sit with.',
        lifeArea: 'joy',
        confidence: 'thin',
        evidence: [cite('E10', 'I almost never write about what I want next.')],
        storyHeading: 'A question for next year',
        story: 'One December note stays with me: I almost never write about what I want next.',
        plan: {
          type: 'start',
          action: 'Start one monthly note about what you want',
          firstStep: 'Write three lines tonight, none about work.',
          quarter: 'Q3',
        },
      },
    ],
    admissions: [
      {
        gap: 'Whether cutting features or the introductions brought the new shops',
        wouldHelp: 'Ask each shop why they signed up',
      },
      {
        gap: 'How November felt. The numbers are there, but no journal entry is',
        wouldHelp: 'One honest line about November',
      },
      { gap: 'What Khaata earns. Shops are counted, but revenue never is', wouldHelp: 'Monthly revenue from your invoices' },
      { gap: 'December’s hours and spending, which are missing', wouldHelp: 'The December row of your monthly sheet' },
    ],
  },
  thin: {
    insights: [
      {
        kind: 'pattern',
        title: 'Testing trouble appears twice',
        finding:
          'Testing comes up in 2 of 4 entries, nine months apart. That hints at an open ownership question, but it is not enough to call a pattern yet.',
        lifeArea: 'work',
        confidence: 'thin',
        evidence: [cite('E1', 'Some confusion about who owns testing.'), cite('E4', 'Testing was late again.')],
        storyHeading: 'Testing, twice',
        story: 'Testing came up in February and again in November. Perhaps we never settled who owns it.',
        plan: {
          type: 'start',
          action: 'Name one owner for testing',
          firstStep: 'Decide it at the next team meeting and write it down.',
          quarter: 'Q1',
        },
      },
      {
        kind: 'turning_point',
        title: 'The August demo may have been a high point',
        finding: 'One entry says the demo was good and the client was happy. Nothing shows what led to it or what followed.',
        lifeArea: 'work',
        confidence: 'thin',
        evidence: [cite('E3', 'Good demo. Client happy.')],
        storyHeading: 'A good day in August',
        story: 'One note from August records a good demo and a happy client.',
        plan: {
          type: 'protect',
          action: 'Protect whatever made the August demo work',
          firstStep: 'Ask the team to name two things that went right.',
          quarter: 'Q2',
        },
      },
      {
        kind: 'blind_spot',
        title: 'The release slip has no recorded cause',
        finding: 'The log says the release slipped by a week, but not why. Without a cause, the next one is hard to prevent.',
        lifeArea: 'growth',
        confidence: 'thin',
        evidence: [cite('E2', 'Release slipped by a week.')],
        storyHeading: 'The week we lost',
        story: 'Our May release slipped by a week. We did not write down why, and we would like to next time.',
        plan: {
          type: 'start',
          action: 'Start a three-line note after every slip',
          firstStep: 'Write the May one from memory: what, why, what next.',
          quarter: 'Q1',
        },
      },
    ],
    admissions: [
      { gap: 'What happened in the 8 months with no entry', wouldHelp: 'One line per month, even a short one' },
      { gap: 'How the team felt. No entry mentions mood or workload', wouldHelp: 'A quick note from each person' },
      { gap: 'Why testing was late, or who it fell to', wouldHelp: 'Sprint notes or ticket history' },
      { gap: 'Whether the team got better or worse over the year', wouldHelp: 'Any measure logged more than twice' },
    ],
  },
};

/** Demo answers to the starter questions for the founder sample. */
export const DEMO_ANSWERS: Record<string, AnswerDraft> = {
  [STARTER_QUESTIONS[0]]: {
    headline: 'March and April drained you most. The long hours came with lost sleep and few days off.',
    confidence: 'strong',
    points: [
      {
        label: 'April',
        detail: 'Your longest month, at 251 hours. You were told to rest for two weeks and took three days.',
        evidence: [cite('E4', 'told me to take two weeks off. I took three days.'), cite('E14', 'hours worked: 251')],
      },
      {
        label: 'March',
        detail: 'You worked 246 hours with one day off, slept five hours, and snapped at Papa.',
        evidence: [cite('E3', 'Sleeping five hours. Snapped at Papa over nothing.'), cite('E13', 'hours worked: 246')],
      },
      {
        label: 'February',
        detail: 'The early sign: a working weekend, and a third week without badminton.',
        evidence: [cite('E2', 'Skipped badminton for the third week.'), cite('E12', 'hours worked: 212')],
      },
    ],
    missing: ['November had 218 hours, but no journal entry says how it felt.'],
  },
  [STARTER_QUESTIONS[1]]: {
    headline: 'Meera, Papa, and badminton. Your lighter entries are nearly all about people or rest.',
    confidence: 'strong',
    points: [
      {
        label: 'Meera',
        detail: 'She was there when you quit the agency, and again on the walk in May.',
        evidence: [
          cite('E1', 'Meera brought samosas and said I looked like myself again.'),
          cite('E5', 'Long walk with Meera by the lake.'),
        ],
      },
      {
        label: 'Papa',
        detail: 'A Sunday without the laptop is the one entry where you wrote that you laughed a lot.',
        evidence: [cite('E9', 'Cooked with Papa and laughed a lot.')],
      },
      {
        label: 'Badminton and sleep',
        detail: 'You played again, slept eight hours, and fixed a bug in one morning.',
        evidence: [cite('E7', 'Slept eight hours and fixed the sync bug in one morning.')],
      },
    ],
    missing: ['Only 10 of 27 entries are journal notes, so some good days may be missing.'],
  },
  [STARTER_QUESTIONS[2]]: {
    headline: 'November looks a little like February did, and you have not written about it.',
    confidence: 'moderate',
    points: [
      {
        label: 'Hours are climbing again',
        detail: 'November had 218 hours and two days off. February had 212 hours and three.',
        evidence: [cite('E12', 'hours worked: 212'), cite('E21', 'hours worked: 218')],
      },
      {
        label: 'A new start before a finish',
        detail: 'You began a second product while billing for the first was still open.',
        evidence: [cite('E27', 'Started a second product before finishing billing for the first.')],
      },
      {
        label: 'Few conversations before building',
        detail: 'You spoke to three shop owners first, yet introductions later brought most of your shops.',
        evidence: [
          cite('E24', 'Talked to only three shop owners before building.'),
          cite('E26', 'Eight came from personal introductions.'),
        ],
      },
    ],
    missing: ['Why the second product felt urgent.'],
  },
};
