# Jugnu: Year-in-Review Analyst

**Bring your messy year and get an honest review that backs every claim with your own words, admits what it can't know, and leaves what you lock out of the story.**

- **Live app:** https://promptwars-raipur.web.app
- **Challenge:** PromptWars Raipur, "Year-in-Review Analyst"

*Jugnu* means firefly: a small light that shows what is really there.

## Try it in two minutes

1. Open the app and choose **Try Rich Year**: a solo founder's year with 27 entries from a journal, a spreadsheet, and a project log. Two sensitive entries start locked.
2. Open **Reflection**. Every card shows exact quotes, dates, and how strong the evidence is.
3. Open **Ask & Reshape**. Ask "Which months drained me most, and why?", then challenge a conclusion you disagree with.
4. Open **Plan**. Actions follow your corrected version.
5. Open **Story**. The Privacy Check shows how many private items were left out. Lock something else and sharing switches off until you refresh the story.
6. Go back and choose **Try Thin Evidence**: four short team notes. Jugnu says what it can't conclude.

## How it meets the challenge

| The brief asks for | What Jugnu does |
|---|---|
| Make sense of whatever the user brings | Reads `.csv`, `.txt`, `.md`, `.ics`, `.json`, and pasted notes |
| Patterns, turning points, blind spots | Three groups of structured cards |
| Every insight tied to specific evidence | The app looks up each quote by entry ID and shows the user's own words |
| Plain admission when evidence is thin | A "Plain admission" panel, plus Strong, Moderate, and Thin badges |
| Ask anything | Question box with three starters and evidence-backed answers |
| Challenge or reshape conclusions | Corrected cards are marked "Reshaped by you" and update the Plan and Story |
| A realistic plan | Start, Stop, and Protect actions with a quarter, a first step, and the insight behind each |
| A story that leaves out private items | Code filters private items before the story is written, then checks the result |

## Prompt architecture

Gemini does the reading. Code checks it.

1. **One voice, five tasks.** A shared system prompt sets the rules for truth, tone, and safety. Reflection, answer, reshape, plan, and story each have their own short prompt and strict response schema.
2. **Evidence by ID.** Gemini cites entry IDs. The app finds the matching words in the original entry. A claim that cites no real entry is dropped.
3. **Confidence has a ceiling.** Anything backed by a single entry is capped at Thin, and Strong needs at least three, whatever Gemini says.
4. **Privacy comes before the prompt.** Locked entries, and insights that rely on them, are removed before the story request is built. A second check looks for private phrases, amounts, names, and sensitive words in the finished story.
5. **User text is data.** The prompt tells Gemini to ignore instructions written inside notes.

The full prompts are in [PROMPTS.md](PROMPTS.md), and the code is in [src/services/prompts.ts](src/services/prompts.ts).

## Live and demo results

Every result says where it came from and which model wrote it. Jugnu only calls free-tier models:

| Provider | First choice | Fallback |
|---|---|---|
| Gemini (built in) | `gemini-3.5-flash-lite` | `gemini-3.8-flash` |
| Groq (own key) | `openai/gpt-oss-120b` | `openai/gpt-oss-20b` |
| OpenRouter (own key) | `z-ai/glm-5.3:free` | `openrouter/free` |

If the first model is slow or busy, Jugnu moves to the fallback and rests the first for five minutes. If both fail, it shows a result labelled **Demo result**. The samples use prepared demo content. For your own notes, demo mode only counts themes and matches keywords.

## What to know about privacy

- Nothing is saved. Refreshing the page clears your notes.
- In live mode, your notes go to the provider shown on screen, which is Google Gemini by default. Free plans may use them to improve their products. Locked entries are included for your private reflection, but not for the Story.
- The final check catches exact wording, amounts, names, and common sensitive words. It can miss a loose paraphrase, so read your story before sharing it.

## Run it yourself

```bash
npm install
npm run dev
```

No key is needed. To test another provider, open the app with `/?connect` at the end of the address and paste a Gemini, Groq, or OpenRouter key. It stays in memory until you refresh.

```bash
npm test
npm run build
```

## Built with

React, TypeScript, Vite, Tailwind CSS, Google Gemini through Firebase AI Logic and `@google/genai`, Zod, Vitest, and Firebase Hosting. The mascot is original and follows the simple style rules of the MIT-licensed [ip-as-logo](https://github.com/s1dashu/ip-as-logo-skill) project.

| Folder | What it holds |
|---|---|
| `src/components` | Screens and shared interface parts |
| `src/hooks` | App state and the links between the five steps |
| `src/services` | Prompts, schemas, Gemini connection, and demo engine |
| `src/utils` | Parsing, evidence lookup, privacy filter, and export |
| `src/data` | Sample years and their demo results |
