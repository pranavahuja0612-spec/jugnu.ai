# Jugnu: Year-in-Review Analyst

**Bring your messy year and get an honest review that backs every claim with your own words, admits what it can't know, and leaves what you lock out of the story.**

- **Live app:** https://promptwars-raipur.web.app
- **Challenge:** PromptWars Raipur, "Year-in-Review Analyst"

*Jugnu* means firefly: a small light that shows what is really there.

## Try it in two minutes

1. Open the app. A misty garden and a three-step guide greet you. Choose **Try Rich Year**: a solo founder's year with 27 entries from a journal, a spreadsheet, and a project log. Two sensitive entries start locked.
2. **Reflection** opens by itself on the **Night Garden**, a 3D island with seven landmarks around a campfire and a Secret Jar for locked items. One button switches to **Evidence List**. If the live answer takes longer than 1.5 seconds, a labelled demo result shows first and the live one replaces it. Choose a landmark to see its insights, exact quotes, dates, and evidence strength, or toggle between **This Year (Evidence)** and **Year Ahead (Garden Forecast)**. Misty landmarks have a **Clear Mist with Jugnu** button that opens **Ask & Reshape**.
3. Open **Ask & Reshape**. Ask "Which months drained me most, and why?", then challenge a conclusion you disagree with.
4. Open **Plan**. Actions follow your corrected version. Commit to a dare in **Plan** or in a landmark drawer to raise that landmark's shown tier by one without changing its evidence tier or confidence badge.
5. Open **Story**. The Privacy Check shows how many private items were left out. Lock something else and sharing switches off until you refresh the story.
6. Choose **Guide** at the top, then **Try Thin Evidence**: four short team notes. Jugnu says what it can't conclude.

## How it meets the challenge

| The brief asks for | What Jugnu does |
|---|---|
| Make sense of whatever the user brings | Reads `.csv`, `.txt`, `.md`, `.ics`, `.json`, and pasted notes |
| Patterns, turning points, blind spots | Three groups of structured cards |
| Every insight tied to specific evidence | The app looks up each quote by entry ID and shows the user's own words |
| Blind spots you can see | The Night Garden lights seven landmarks around a campfire plus the Secret Jar for locked items, based on evidence strength and kept dares, never on how well life went. Mist marks thin evidence and blind spots show a hidden path |
| Plain admission when evidence is thin | A "Plain admission" panel, plus Strong, Moderate, and Thin badges |
| Ask anything | Question box with three starters and evidence-backed answers |
| Challenge or reshape conclusions | Corrected cards are marked "Reshaped by you" and update the Plan and Story |
| A realistic plan | Start, Stop, and Protect actions with a quarter, a first step, and the insight behind each |
| A story that leaves out private items | Code filters private items before the story is written, then checks the result. A reshaped insight with your note stays out until you tick "OK to share" |

## Prompt architecture

Gemini does the reading. Code checks it.

1. **One voice, five tasks.** A shared system prompt sets the rules for truth, tone, and safety. Reflection, answer, reshape, plan, and story each have their own short prompt and strict response schema.
2. **Evidence by ID.** Gemini cites entry IDs. The app finds the matching words in the original entry. A claim that cites no real entry is dropped.
3. **Confidence has a ceiling.** Anything backed by a single entry is capped at Thin, and Strong needs at least three, whatever Gemini says.
4. **Privacy comes before the prompt.** Locked entries, and insights that rely on them, are removed before the story request is built. So are reshaped insights carrying your note, unless you tick "OK to share". A second check looks for private phrases, amounts, names, and sensitive words in the finished story.
5. **User text is data.** The prompt tells Gemini to ignore instructions written inside notes.

The full prompts are in [PROMPTS.md](PROMPTS.md), and the code is in [src/services/prompts.ts](src/services/prompts.ts).

## Live and demo results

Every result says where it came from and which model wrote it. Jugnu only calls free-tier models:

| Provider | First choice | Fallback |
|---|---|---|
| Gemini (built in) | `gemini-3.8-flash` | `gemini-3.5-flash-lite` |
| Groq (own key) | `openai/gpt-oss-120b` | `openai/gpt-oss-20b` |
| OpenRouter (own key) | `z-ai/glm-5.3:free` | `openrouter/free` |

If the first model is busy or takes longer than 1.5 seconds, the fallback starts too and the first good answer wins. The slow model then rests for five minutes. A busy service gets one retry of at most 2 seconds. A refused key, used-up credit, or lost connection goes straight to a result labelled **Demo result**, and the badge at the top changes to **Demo Mode**.

The two samples use prepared demo results. For your own notes, offline mode runs a small search engine in the browser (TF-IDF with cosine similarity, plus related concepts), so it can find "exhausted" when you ask what "drained" you. It quotes real entries and doesn't guess at causes.

## Efficiency

| Safeguard | What it does | Where |
|---|---|---|
| Web Worker with streaming reads | Files up to 15 MB are read in chunks and parsed away from the main thread, so the page stays responsive. A year can hold up to 5,000 entries, and the app says so if a file has more. If a worker fails or does not start within 2 seconds, the same code runs directly. | `src/workers/parser.worker.ts`, `src/utils/fileReader.ts` |
| Paged entry list | Shows 50 entries at a time, so a list of 5,000 stays light. | `src/components/EntryList.tsx` |
| LRU answer cache | Repeated requests reuse a saved answer. Only the 50 most recently used are kept. | `src/services/aiClient.ts`, `src/utils/lruCache.ts` |
| Token budget | Before each request, long notes are shortened and entries are chosen to fit: the most relevant first, then an even spread across the year. | `src/utils/contextBudget.ts` |
| Loaded when needed | The Gemini and Firebase code, the Ask, Plan, and Story steps, the demo engine, and the sample data download only when first used. With `zod/mini`, this cut the main bundle from 444 kB to 373 kB (144 kB to 124 kB gzipped), landing screen included. | `src/App.tsx`, `src/hooks/useWorkspace.ts`, `src/services/gemini.ts` |
| Cancelled requests | Every model call carries an `AbortSignal`. It stops when you switch sample, clear, edit entries, or ask a new question, at the 20-second deadline, and for the model that loses the race. | `src/services/aiClient.ts`, `src/hooks/useWorkspace.ts` |
| Draws only what changed | Insight, answer, and plan cards and the garden panels are memoised. The Story's out-of-date check reuses the privacy check already made for the page, and each set of entries is fingerprinted once. | `src/components/InsightCard.tsx`, `src/hooks/useWorkspace.ts` |
| Lazy 3D garden | Three.js stays out of the first page load and downloads only when the garden opens. Pixel ratio is capped at 2, drawing stops when the tab is hidden, off screen, or reduced motion is on, and GPU resources are freed when leaving. | `src/components/NightGarden.tsx`, `src/utils/gardenScene.ts` |

## Security

- **No Gemini key in the site.** Requests go through Firebase AI Logic.
- **App Check support.** Uses reCAPTCHA Enterprise. Set `VITE_RECAPTCHA_SITE_KEY` at build time and turn on enforcement in Firebase, and only this site can use the project's Gemini quota. See `.env.example`.
- **Request limit.** A sliding window allows 12 live requests a minute in each tab (`src/utils/rateLimiter.ts`).
- **Prompt injection defence.** User text goes inside `<untrusted_...>` blocks with angle brackets escaped, so a note can't close the block and pose as instructions.
- **Safe JSON uploads.** `__proto__`, `constructor`, and `prototype` keys are dropped at every depth of an uploaded file (`src/utils/parser.ts`).
- **Clear key and wipe data.** One button at the foot of every step cancels running requests and resets the key, notes, results, and saved answers held in memory.
- **Security headers.** A strict Content-Security-Policy that names each Google host exactly, with no wildcards, and Strict-Transport-Security, plus `nosniff`, frame blocking, and a referrer policy, in `firebase.json`.
- **No outside assets.** All 3D shapes, textures, and Web Audio sound are built in code with no external textures, models, or audio files, so the Content-Security-Policy did not need loosening.

## Accessibility

- A skip link, a full keyboard tab pattern (arrow keys, Home, End), and visible focus
- Status messages announced to screen readers, and problems announced at once as alerts
- Evidence strength is always written in words, never shown by colour alone
- Animation turns off when the device asks for reduced motion, including stopping the 3D garden animation loop
- Without WebGL, or if 3D fails, a flat SVG drawing of the same garden appears, and the landmark buttons work the same

## What to know about privacy

- Your notes, results, and key are never saved. Refreshing the page clears them. The only thing Jugnu keeps in your browser is whether you hid the guide. Google reCAPTCHA, which App Check uses, keeps a token of its own there.
- In live mode, your notes go to the provider shown on screen, which is Google Gemini by default. Free plans may use them to improve their products. Locked entries are included for your private reflection, but not for the Story.
- The final check catches exact wording, amounts, names, and common sensitive words. It can miss a loose paraphrase, so read your story before sharing it.

## Run it yourself

```bash
npm install
npm run dev
```

No key is needed. To use another provider, choose the badge at the top right and paste a free Gemini, Groq, or OpenRouter key. It stays in memory until you refresh.

```bash
npm test
npm run build
```

Separate tests check that an unrelated change does not redraw an insight card, that 5,000 entries are parsed, indexed, and turned into a garden within a time limit, and that no entry or note text reaches browser storage.

The tests cover parsing, quotes, privacy, the AI client, rate limits, the token budget, offline search, garden growth rules, 3D geometry, and sound. `src/App.integration.test.tsx` runs the main workflows through the real interface.

## Built with

React, TypeScript, Vite, Tailwind CSS, Three.js, Google Gemini through Firebase AI Logic and `@google/genai`, Zod, Vitest, and Firebase Hosting. The mascot is original and follows the simple style rules of the MIT-licensed [ip-as-logo](https://github.com/s1dashu/ip-as-logo-skill) project.

| Folder | What it holds |
|---|---|
| `src/components` | Screens and shared interface parts |
| `src/hooks` | App state and the links between the five steps |
| `src/services` | Prompts, schemas, Gemini connection, and demo engine |
| `src/workers` | Background file parsing |
| `src/utils` | Parsing, search, token budget, rate limit, evidence lookup, privacy filter, and export |
| `src/data` | Sample years and their demo results |
