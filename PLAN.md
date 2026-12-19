# PLAN.md: 3-Hour Live Sprint

**Status: scope APPROVED. Building v1 in the 30-minute warm-up sprint. The same problem continues into the Main Round.**

- **App name:** Jugnu (a firefly that lights up what your year really shows)

- **Challenge:** Warm-up, "Year-in-Review Analyst"
- **Problem statement (official, word for word):**
  > Build a GenAI-powered assistant that turns a person's or team's year into honest, insight-rich reflection. Generative AI must be the engine that makes sense of whatever the user brings (journal notes, calendar exports, expense or activity CSVs, project logs, retrospectives), uncovering patterns, turning points, and blind spots, with every insight tied to specific evidence and a plain admission when the evidence is thin. Users should be able to ask anything about their year, such as 'which months drained me most, and why?', and challenge or reshape the conclusions. The assistant should convert its findings into a realistic plan for the year ahead and a shareable year-in-review story that leaves out anything the user marks private.
- **Chosen app shape:** One-page workspace with 5 connected tabs: Your Year > Reflection > Ask & Reshape > Plan > Story
- **One-sentence pitch:** Bring your messy year and get an honest review that proves every claim, admits what it can't know, and never shares what you lock.
- **Live URL:** https://promptwars-raipur.web.app

## Scope

### Must-haves
1. **Your Year:** upload (.csv, .txt, .md, .ics, .json) or paste, parsed into a clean list. Private lock on every entry and topic. 2 sample buttons.
2. **Reflection:** Pattern, Turning Point, and Blind Spot cards with exact quotes, dates, and a Strong / Moderate / Thin badge. "Plain Admission" box. Lock and Challenge buttons on every card.
3. **Ask & Reshape:** question box, 3 starter questions, structured answers with evidence. Challenged insights update and show "Reshaped by you".
4. **Plan:** Start / Stop / Protect actions, each with a target quarter and a link to the insight behind it.
5. **Story:** editorial story card. Copy, .txt, .md, and print. "Privacy Check: X private items excluded".

### Trust rules, enforced by app code as well as the prompt
- **Quotes:** the app looks up every quote by entry ID and shows the user's own words. Small punctuation differences never drop a card. A card that cites no real entry is not shown.
- **Confidence:** a card backed by only one entry can never score above Thin.
- **Privacy:** locked entries, and any insight that relies on one, are removed by code before the story request. Locked entries still inform the private Reflection, Ask, and Plan tabs.
- **Staleness:** a new lock or reshape marks the Story out of date. Copy and download stay off until the Story is refreshed. The Plan rebuilds itself after a reshape.

### Samples
- **Rich Year:** solo founder, mixed journal, monthly expense/hours rows, and project logs. 2 sensitive items: burnout and income drop.
- **Thin Evidence:** 4-entry team log that must trigger the "Plain Admission" box and Thin badges.

### Cut
- Accounts, saved history, database, PDF and image uploads, calendar sign-in, public share links, charts

## 30-Minute Warm-up Sprint (current)
- [x] 0-3 min: install tools, confirm Gemini model name
- [x] 3-9 min: parsing, quote lookup, confidence cap, privacy filter
- [x] 9-13 min: Gemini connection, caching, retry, demo fallback
- [x] 13-21 min: five tabs and Jugnu mascot
- [x] 21-25 min: unit tests, production build, full click-through
- [x] 25-27 min: Git checkpoint and local preview
- [ ] 27-30 min: user test, publish, submit

- [x] Hosted Gemini through Firebase AI Logic, with no key in the site
- [x] Free-tier models only, with Groq and OpenRouter key detection at `/?connect`

## Main Round Expansion
- [x] Night Garden map: 6 areas (people, work, rest, money, joy, growth) lit by how much evidence each has. Entries and insights already carry a `lifeArea` tag for this.
- [x] Tap an area to filter its entries and insights

## Main Round Upgrades (from the 92.25 warm-up score)
- [x] Efficiency: Web Worker file reading to 15 MB, paged entry list, LRU cache, token budget
- [x] Security: App Check wiring, request limit, untrusted-data tags, security headers
- [x] Free-tier models with Groq and OpenRouter keys
- [x] Offline TF-IDF search
- [x] Workflow tests, keyboard tabs, skip link
- [x] reCAPTCHA Enterprise site key created and built into the site
- [x] Sample buttons: instant banner, Reflection opens by itself, no silent failures
- [x] Fail-fast AI fallback and a free-key button on the status badge
- [x] USER: register the key in Firebase App Check with reCAPTCHA Enterprise
- [ ] Turn on App Check enforcement once live requests are verified

## 3D Night Garden (scope extended by the user)
- [x] Seven life areas and growth engine
- [x] 3D garden with flat fallback
- [x] Dares that bloom landmarks
- [x] Procedural sound
- [x] Twilight shell
- [x] Tests and build pass
- [x] Deployed to Firebase Hosting
- [ ] Checked on a real phone

## Hardening pass (tagged `score-97` before it began)
- [x] Reshaped insights with a note stay out of the Story unless "OK to share" is ticked
- [x] 3D Night Garden opens by itself again, at the user's request. Three.js loads with Reflection, not on the first page
- [x] Lazy tabs and demo engine, zod/mini
- [x] AbortSignal through every Generate call
- [x] Deployed and checked on the live site
- [x] Requests also cancel on sample switch, clear, entry edits, and a new question
- [x] Prototype keys ignored in uploaded JSON, Strict-Transport-Security, "Clear key and wipe data"
- [x] Submission 2 deployed and checked on the live site

## Landing screen (tagged `submission-2` before it began, requested by the user)
- [x] Misty SVG garden and "How Jugnu works" guide, without Three.js
- [x] Hide, Escape, and reopen, with only that choice remembered
- [x] Deployed and checked on the live site

# Main Round Phases

## Phase 1 (0:00-0:20): Decode and lock scope
- [x] Problem decoded in plain English: who it is for, what hurts, what judges want
- [x] App shape and one-sentence pitch chosen
- [x] Scope locked: must-haves listed, everything else cut
- [x] Screen plan approved by the user

## Phase 2 (0:20-0:45): Local clickable prototype
- [x] Vite + React + Tailwind app running locally
- [x] Structured result cards built, including "Missing Info"
- [x] Realistic mock data behind a mock toggle
- [x] 2 "Try Sample" buttons working: one standard, one tricky edge case
- [ ] Git checkpoint

## Phase 3 (0:45-0:55): First live deploy
- [x] Deployed to Firebase Hosting and live URL added above
- [ ] Live site checked on a phone
- [ ] Git checkpoint

## Phase 4 (0:55-1:50): Live Gemini
- [x] Gemini API connected with a strict response schema
- [x] Live results fill the structured cards
- [x] Identical inputs cached
- [x] 429 retry and graceful fallback tested
- [x] Runtime system prompt saved in `PROMPTS.md`
- [ ] Deploy v2 checked on the live URL
- [ ] Git checkpoint

## Phase 5 (1:50-2:35): Polish and stress test
- [ ] High-contrast polish, readable from 5 feet away
- [ ] Hostile inputs tested: empty, 2-word, gibberish, very long, broken files
- [ ] Privacy leak test: lock the burnout and income items, then confirm neither appears in the story, copy, or downloads
- [ ] Reshape test: challenge an insight, then confirm the Plan and Story both change
- [ ] Every button works
- [ ] Git checkpoint
- [ ] FEATURE FREEZE at 2:35: bug fixes only from here

## Phase 6 (2:35-2:50): Ship and submit
- [ ] Final deploy checked on laptop and phone
- [ ] Judge-ready `README.md` with a Prompt Architecture section
- [x] Checked for secrets, then pushed to public GitHub
- [ ] Submitted early, by 2:50

**2:50-3:00 is emergency buffer. Plan no work here.**
