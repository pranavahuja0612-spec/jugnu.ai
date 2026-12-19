# AGENTS.md: Master Rules

Shared rules for Claude Code and Antigravity. Solo 3-hour hackathon (PromptWars Raipur).
These rules are non-negotiable. If a request conflicts with one, say so before acting.

## Working with the user
- The user builds in plain English. Explain anything they must approve in simple terms, without jargon.
- Check `PLAN.md` before starting a task. Only build what is in the locked scope.

## 1. Stack
- Lightweight single-page web app: Vite + React + Tailwind.
- Icons: `lucide-react` only.
- No heavy backend unless the problem truly requires one.
- Hosting: Firebase Hosting, project `promptwars-raipur`.

## 2. AI Backend
- Google Gemini API through Firebase AI Logic (preferred for browser-only apps) or `@google/genai`.
- Never use the deprecated `@google/generative-ai` SDK.
- Confirm the current Gemini model name in official docs before wiring it in. Do not guess.
- Never put a private Gemini API key in browser code or commit one to Git. The repo goes public.

## 3. No Chatbot Wrappers
- Every AI output fills structured visual cards: scores, tags, checklists, diffs, or roadmaps.
- Enforce a strict response schema on every Gemini call, and validate the result before rendering it.
- Keep copy concise. Never dump raw markdown or long paragraphs on screen.

## 4. Anti-Hallucination and Edge Cases
- Always instruct Gemini to list missing or vague input in a clear "Missing Info" card, never to invent facts.
- Handle these gracefully, with a helpful next step and no crash:
  - Empty input: block the call and show a prompt to add detail.
  - 2-word input: return what is supportable and fill the "Missing Info" card.
  - Gibberish: say it could not be understood and offer the sample buttons.

## 5. Demo-Proof Reliability
- Build the UI first with realistic fake sample data behind a clean mock toggle.
- Include 2 one-click "Try Sample" buttons: one standard case, one tricky edge case.
- Cache identical inputs so repeat runs are instant and use no quota.
- On a 429 rate limit, retry automatically with increasing waits, then show a graceful fallback result.
- Label mock, cached, and fallback results with a small on-screen tag. Never present them as live AI output.

## 6. Visual Taste
- Bold, high-contrast editorial/industrial layout, readable from 5 feet away on a projector.
- Clean typography, sharp borders, generous whitespace.
- Zero generic purple-blue AI gradients. Zero dead buttons.
- Must also work on a phone screen.

## 7. Git Safety
- Commit a clean, working checkpoint after each milestone, so any late edit can be rolled back.
- Use clear messages, such as `checkpoint: phase 2 clickable prototype`.
- Never commit secrets, `.env` files, or `node_modules`.

## 8. Documentation
- Keep `PROMPTS.md` updated with the strongest architectural prompts and the runtime Gemini system rules.
- Record prompts as they are used, so they can drop straight into `README.md` before submission.
