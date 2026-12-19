import { LIFE_AREAS, type LifeArea } from '../types';

/** Words that are often private. Used to suggest a lock and to catch leaks. */
export const SENSITIVE_TERMS =
  /\b(burn(?:ed|t)?[- ]?out|anxiety|depress\w*|therap(?:y|ist)|doctor|hospital|diagnos\w*|medication|miscarriage|divorc\w*|breakup|debt|salary|income|fired|laid off|lawsuit|panic attacks?|addiction|funeral|died)\b/gi;

const AREA_TERMS: Record<LifeArea, RegExp> = {
  work: /\b(hours worked|work\w*|ship\w*|launch\w*|project\w*|clients?|releases?|testing|sprint\w*|meetings?|products?|customers?|features?|bugs?|deadline\w*|demo|kickoff|agency|shops?|laptop)\b/gi,
  people: /\b(friends?|family|papa|mummy|mom|mum|dad|mother|father|brother|sister|wife|husband|partner|cousin|team\w*|introduc\w*|together)\b/gi,
  mental: /\b(burn(?:ed|t)?[- ]?out|anxi\w*|stress\w*|overwhelm\w*|depress\w*|therap\w*|counsel\w*|mental\w*|moods?|worr\w*|scared|panic\w*|lonel\w*|calm\w*|peaceful|meditat\w*|mindful\w*|overthink\w*|snapped)\b/gi,
  physical: /\b(sleep\w*|slept|rest(?:ed|ing|ful)|(?<!the )rest|days off|walk\w*|exhaust\w*|tired|doctor|hospital|sick|illness|fever|headaches?|injur\w*|health\w*|energy|gym|yoga|badminton|cricket|football|swim\w*|cycling|exercis\w*|workouts?)\b/gi,
  money: /(₹|\$|\b(income|expens\w*|revenue|salary|rent|paid|invoice\w*|budget\w*|retainer|savings?)\b)/gi,
  joy: /\b(laugh\w*|cook\w*|music|play(?:ed|ing)?|games?|movies?|fun|party|trips?|holiday\w*|vacation|weekend|celebrat\w*|danc\w*)\b/gi,
  growth: /\b(learn\w*|courses?|goals?|books?|reading|want|started|quit|habits?|skills?|first|finally)\b/gi,
};

/** Picks the area with the most keyword hits. On a tie, the one mentioned first wins. */
export function classifyLifeArea(text: string): LifeArea {
  let best = { area: 'growth' as LifeArea, hits: 0, firstAt: Infinity };
  for (const area of LIFE_AREAS) {
    const matches = [...text.matchAll(AREA_TERMS[area])];
    const firstAt = matches[0]?.index ?? Infinity;
    if (matches.length > best.hits || (matches.length === best.hits && firstAt < best.firstAt)) {
      best = { area, hits: matches.length, firstAt };
    }
  }
  return best.area;
}

export function looksSensitive(text: string): boolean {
  return text.search(SENSITIVE_TERMS) !== -1;
}

/** Grief, loss, and crisis. Wide on purpose: staying quiet by mistake does no harm, celebrating does. */
const TENDER_TERMS =
  /\b(grie(?:f|v\w*)|mourn\w*|bereave\w*|funeral|cremat\w*|died|dead|death|passed away|lost (?:my|our|his|her|their) \w+|loss(?:es)?|miscarr\w*|stillb\w*|suicid\w*|self[- ]harm\w*|overdos\w*|crisis|panic attacks?|(?:nervous|mental|emotional) breakdown|cancer|terminal|abus\w*|assault\w*)\b|मृत्यु|निधन|देहांत|गुज़?र गए|अंतिम संस्कार/i;

/** "Read the Room": true when a text needs a gentle tone and no celebration. */
export const isTenderText = (text: string) => TENDER_TERMS.test(text);

const STOP_WORDS = new Set(
  (
    'a about after again all also am an and any are as at back be because been before being but by can could did do does dont during each ' +
    'even every for from get go got had happen happened has have he her him his how i if in into is it its just like made make many me more ' +
    'most month months much my no not of off on one only or our out over really said she should so some something still such tell than that ' +
    'the their them then there these they thing things this those through time to too two up us very was we week weeks went were what when ' +
    'where which while who why will with would year years you your ' +
    'मैं मैंने मुझे मेरा मेरी मेरे हम है हैं था थी थे हूँ हो हुआ हुई का की के को में से ने पर और या यह वह ये वो एक भी तो ही कब क्या कौन किस किसने कैसे क्यों'
  )
    .normalize('NFKC')
    .split(' '),
);

/** Splits text into lowercase words in any script. Combining marks stay attached, so Hindi words survive. */
export function splitWords(text: string): string[] {
  return text.normalize('NFKC').toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];
}

export const isStopWord = (word: string) => word.length < 2 || STOP_WORDS.has(word);

/** Light English stemmer: "walks", "walked" and "walking" share a stem. Other scripts pass through. */
export function stemWord(word: string): string {
  if (!/^[a-z]{4,}$/.test(word)) return word;
  let stem = word.replace(/(?:ies|ied)$/, 'y').replace(/([^su])s$/, '$1');
  const root = stem.replace(/(?:ing|(?<!e)ed)$/, '');
  if (root !== stem && root.length >= 3 && /[aeiouy]/.test(root)) {
    stem = root.replace(/([^aeiouylsz])\1$/, '$1');
  }
  return stem.length >= 4 ? stem.replace(/e$/, '') : stem;
}

export type Concept = 'strain' | 'lift' | 'change' | 'rest' | 'money' | 'exercise' | 'family';

/** Words and two-word phrases that point to the same idea, so a question can match an entry without sharing a word. */
const CONCEPT_TERMS: Record<Concept, string> = {
  strain:
    'exhausted, exhaustion, tired, drained, burnout, burn out, burnt out, stress, stressful, anxious, anxiety, overwhelmed, snapped, ' +
    'skipped, late, slipped, missed, delay, confusion, confused, worry, scared, angry, sick, sad, grief, lost, died, funeral, lonely, ' +
    'cried, frustrated, struggle, difficult, hard, tough, worst, sleepless, no sleep, not sleep, slept badly, sleeping badly, ' +
    'slept poorly, bad sleep, slept five, sleeping five, slept four, sleeping four, थकान, थका, थकी, थक, तनाव, चिंता, परेशान, उदास, बीमार, मुश्किल',
  lift:
    'laugh, laughter, happy, happier, happiness, lighter, fun, celebrate, celebration, proud, love, calm, calmer, joy, joyful, grateful, ' +
    'relief, relieved, won, great, good, best, enjoy, smile, delighted, peaceful, walk, slept well, slept eight, lifted, uplifting, ' +
    'खुश, खुशी, हँसी, हंसी, हँसे, हंसे, गर्व, मज़ा, सुकून, अच्छा',
  change:
    'quit, resigned, left, joined, started, ended, moved, launched, finally, married, graduated, new job, change, turning point, शादी',
  rest: 'sleep, slept, rest, nap, holiday, vacation, days off, day off, relax, नींद, आराम, छुट्टी',
  money: 'money, income, expense, rent, salary, paid, pay, invoice, budget, savings, debt, loan, revenue, पैसा, पैसे, किराया',
  exercise: 'exercise, gym, yoga, badminton, cricket, football, swim, cycling, jog, workout, sport, व्यायाम, योग',
  family: 'family, papa, mummy, mom, mum, dad, mother, father, parents, brother, sister, wife, husband, परिवार, माँ, पापा, भाई, बहन',
};

const CONCEPTS_BY_TERM = new Map<string, Concept[]>();
for (const concept of Object.keys(CONCEPT_TERMS) as Concept[]) {
  for (const term of CONCEPT_TERMS[concept].split(', ')) {
    const key = splitWords(term).map(stemWord).join(' ');
    const known = CONCEPTS_BY_TERM.get(key) ?? [];
    if (!known.includes(concept)) CONCEPTS_BY_TERM.set(key, [...known, concept]);
  }
}

const NEGATIONS = new Set(['not', 'no', 'never', 'without', 'isnt', 'wasnt', 'didnt', 'dont', 'nothing']);
const INTENSIFIERS = new Set(['very', 'so', 'too', 'that', 'really', 'feel', 'feeling']);

function isNegated(words: string[], index: number): boolean {
  const previous = words[index - 1] ?? '';
  return NEGATIONS.has(previous) || (INTENSIFIERS.has(previous) && NEGATIONS.has(words[index - 2] ?? ''));
}

interface TextAnalysis {
  /** Stems without stop words. A negated idea such as "not tired" becomes "not:tir". */
  terms: string[];
  /** One item per mention, so repeated signals count for more. */
  concepts: Concept[];
}

export function analyseText(text: string): TextAnalysis {
  const words = splitWords(text);
  const stems = words.map(stemWord);
  const terms: string[] = [];
  const concepts: Concept[] = [];
  stems.forEach((stem, index) => {
    const wordConcepts = CONCEPTS_BY_TERM.get(stem) ?? [];
    const phraseConcepts = CONCEPTS_BY_TERM.get(`${stem} ${stems[index + 1] ?? ''}`) ?? [];
    const negated = wordConcepts.length > 0 && isNegated(words, index);
    concepts.push(...phraseConcepts, ...(negated ? [] : wordConcepts));
    if (!isStopWord(words[index] ?? '')) terms.push(negated ? `not:${stem}` : stem);
  });
  return { terms, concepts };
}
