import type { LifeArea } from '../types';

/** Words that usually signal a hard stretch. */
export const DRAIN_TERMS =
  /\b(burn(?:ed|t)?[- ]?out|exhaust\w*|tired|drain\w*|stress\w*|anxi\w*|snapped|skipped|late|slipped|missed|confusion|overwhelm\w*|lost|sad|sick|worried|angry|grief|died|funeral|scared|no sleep|five hours)\b/i;

/** Words that usually signal a lift. */
export const LIFT_TERMS =
  /\b(laugh\w*|happy|good|walk\w*|lighter|fun|celebrat\w*|proud|love\w*|slept|won|great|thank\w*|calm|joy\w*|grateful|relief)\b/i;

/** Words that are often private. Used to suggest a lock and to catch leaks. */
export const SENSITIVE_TERMS =
  /\b(burn(?:ed|t)?[- ]?out|anxiety|depress\w*|therap(?:y|ist)|doctor|hospital|diagnos\w*|medication|miscarriage|divorce|breakup|debt|salary|income|fired|laid off|lawsuit|panic attacks?|addiction|funeral|died)\b/gi;

const AREA_TERMS: Record<LifeArea, RegExp> = {
  work: /\b(hours worked|work\w*|ship\w*|launch\w*|project\w*|clients?|releases?|testing|sprint\w*|meetings?|products?|customers?|features?|bugs?|deadline\w*|demo|kickoff|agency|shops?|laptop)\b/gi,
  people: /\b(friends?|family|papa|mummy|mom|mum|dad|mother|father|brother|sister|wife|husband|partner|cousin|team\w*|introduc\w*|together)\b/gi,
  rest: /\b(sleep\w*|slept|rest\w*|days off|walk\w*|holiday\w*|vacation|burnout|doctor|exhaust\w*|tired|weekend)\b/gi,
  money: /(₹|\$|\b(income|expens\w*|revenue|salary|rent|inr|paid|invoice\w*|budget\w*|retainer|savings?)\b)/gi,
  joy: /\b(laugh\w*|cook\w*|music|badminton|games?|movies?|fun|party|trips?|celebrat\w*|danc\w*)\b/gi,
  growth: /\b(learn\w*|courses?|goals?|books?|reading|want|started|quit|habits?|skills?|first|finally)\b/gi,
};

const AREA_ORDER: LifeArea[] = ['money', 'rest', 'people', 'joy', 'work', 'growth'];

/** Picks the area with the most keyword hits. Ties go to the more personal area. */
export function classifyLifeArea(text: string): LifeArea {
  let best: LifeArea = 'growth';
  let bestScore = 0;
  for (const area of AREA_ORDER) {
    const score = text.match(AREA_TERMS[area])?.length ?? 0;
    if (score > bestScore) {
      best = area;
      bestScore = score;
    }
  }
  return best;
}

export function looksSensitive(text: string): boolean {
  return text.search(SENSITIVE_TERMS) !== -1;
}
