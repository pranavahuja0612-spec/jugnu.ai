# PROMPTS.md: Prompt Architecture

## Build-Time Prompts
<!-- The strongest prompts used to design and build the app. Copy the block below for each one. -->

### [Prompt name]
- **Phase:**
- **Goal:**
- **Prompt:**
- **Why it worked:**

## Runtime Gemini System Prompt & Rules
<!-- Exactly what the live app sends to Gemini. Keep in sync with the code. -->

- **Model:**
- **System prompt:**
- **Response schema:**
- **Missing Info rules:**
- **Settings (temperature, limits):**

## Demo Reliability Safeguards
<!-- What keeps the demo working. Fill in only what is built and tested. -->

- **Mock toggle:**
- **Sample 1 (standard case):**
- **Sample 2 (tricky edge case):**
- **Caching:**
- **429 retry and fallback:**
- **Empty, 2-word, and gibberish handling:**
