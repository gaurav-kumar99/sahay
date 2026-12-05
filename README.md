# Sahay — Disaster Message Triage (Decision-Support Prototype)

> **Disclaimer:** *Decision-support prototype, not a real emergency service.*

Sahay is a control-room triage web app that converts messy **Hindi, Bengali (native script and romanized), and English** disaster messages into a ranked, explainable, human-verified action queue.

- **Live URL:** Deploy locally (`http://localhost:3000`) or on Vercel/Node.js (see [Deployment](#deployment)).

---

## Architecture & Pipeline

```mermaid
flowchart TD
  A["Operator Input: Single / Bulk / Voice / Simulate Night"] --> B["Validation & Rate Limit (/api/triage)"]
  B --> C["PII Masking (mask.ts: ASCII, Hindi & Bengali digits)"]
  C --> D{"Stage 1: Extractor"}
  D -- "GEMINI_API_KEY configured" --> E["Gemini API (extract.v1 + responseSchema + Zod + Quote Check)"]
  D -- "API error / offline / 429" --> F["Keyword Fallback (fallback.v1)"]
  E -- "Retry once, then fail" --> F
  E --> G["Stage 2: Prioritizer (plain code + life-threat guardrails)"]
  F --> G
  G --> H["Stage 3: Deduper (plain code, location evidence + unmerge)"]
  H --> I["Stage 4: Planner (plain code, Suggestion only, no dispatch)"]
  I --> J["Stage 5: Auditor (plain code, Needs human verification)"]
  J --> K["Human-Verified Action Queue + Verified Leaflet OSM Map"]
```

### The Five Pipeline Stages

| Stage | Module | Implementation | Purpose |
|---|---|---|---|
| **1. Extractor** | `src/lib/pipeline/extractor.ts`, `src/lib/pipeline/fallback.ts` | **Gemini** (`@google/genai`, server-only) with **plain-code** Zod validation, exact substring quote check, and deterministic keyword fallback | Extracts `language`, `location`, `peopleCount`, `injuries`, `resources`, `urgency`, `confidence`, and `reason`. Missing facts are `null`. Any fact whose quote is not an exact substring of the masked message is nulled. |
| **2. Prioritizer** | `src/lib/pipeline/prioritizer.ts` | **Plain code** | Ranks `Critical > High > Medium > Low`. Enforces safety guardrails so life-threatening cases (e.g., trapped, drowning, unconscious, stranded + injury) can never be ranked `Low`. |
| **3. Deduper** | `src/lib/pipeline/deduper.ts` | **Plain code** | Merges reports only when both share normalized location evidence and a compatible incident type/need. Never merges when either location is `null`. Marks unsure matches as `Possible duplicate`, highlights conflicts (e.g. `3 vs 8 people`), and supports **Unmerge**. |
| **4. Planner** | `src/lib/pipeline/planner.ts` | **Plain code** | Suggests teams and resources in priority order based only on verified extracted facts, labeled **Suggestion only · No dispatch**. |
| **5. Auditor** | `src/lib/pipeline/auditor.ts` | **Plain code** | Flags **Needs human verification** with exact reasons for low confidence (`< 60%`), missing location on `Critical`/`High` cases, conflicting facts, failed quote verification, or prompt-injection / XSS / prank text. Never silently deletes or downgrades a report. |

---

## Prompt Structure & Versioning

Prompts are stored and versioned in `/prompts`:
- [`prompts/extract.v1.ts`](prompts/extract.v1.ts) (`PROMPT_VERSION = "extract.v1"`):
  - System instruction enforces untrusted-data framing (`<untrusted_message>...</untrusted_message>`), instructs Gemini to ignore embedded commands/injections, requires `null` for missing facts, and requires an exact verbatim `quote` substring for every non-null extracted fact.
  - Paired with `GEMINI_RESPONSE_SCHEMA` (`responseMimeType: "application/json"`) matching the Zod `ExtractionSchema`.
- Fallback extractor uses `promptVersion = "fallback.v1"`.

---

## Safety & Privacy Controls

- **PII Masking (`src/lib/safety/mask.ts`)**: Masks phone numbers and Aadhaar/PAN/explicit IDs—including **ASCII (`0-9`), Hindi/Devanagari (`०-९`), and Bengali (`০-৯`) digits**—before calling Gemini and before rendering in the UI.
- **No Raw HTML**: All message text, reasons, and Leaflet map popups (`textContent`) render as safe text nodes; `dangerouslySetInnerHTML` is never used.
- **Input Validation & Rate Limiting**: `TriageRequestSchema` (`src/lib/safety/validate.ts`) caps messages at 2,000 characters and 50 messages per bulk request; `checkRateLimit` (`src/lib/safety/rateLimit.ts`) enforces a sliding-window per-IP limit on `POST /api/triage`.
- **Security Headers (`next.config.ts`)**: Sets `Permissions-Policy: microphone=(self)`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Content-Security-Policy` allowing OpenStreetMap tile images (`https://*.tile.openstreetmap.org`).

---

## Setup, Environment Variables & Tests

### Prerequisites
- Node.js 20+ and npm

### Local Setup
```bash
npm install
cp .env.example .env.local
# Edit .env.local and add your GEMINI_API_KEY (never commit .env.local)
npm run dev
```

### Environment Variables (`.env.example`)
| Variable | Description | Default |
|---|---|---|
| `GEMINI_API_KEY` | Server-side Google Gemini API key (optional; if unset or failing, app uses keyword fallback and shows the **AI offline** banner) | — |
| `GEMINI_MODEL` | Gemini model ID from `ai.google.dev/gemini-api/docs/models` | `gemini-3.5-flash-lite` |

### Running Tests & Build
```bash
npm test       # Vitest unit & integration tests
npm run build  # Next.js TypeScript check & production build
```

---

## Evaluation Method & Saved Results

The **Trust Panel** (`POST /api/eval`, `src/lib/eval/evaluate.ts`) evaluates extraction and prioritization against a separate 32-message labelled dataset (`src/data/labelledTestSet.json`) that was not used to tune rules or prompts.

- **Hallucination rate** = `(non-null predicted values unsupported by the message) / (all non-null predicted values)`, measured **both before and after** `verifyQuotes()`.

### Latest Saved Run (`src/data/evalResults.json`)
- **Mode:** `fallback` (`keyword-fallback`, `fallback.v1`)
- **Date:** `2026-12-05T06:43:53.451Z`
- **Sample size (`n`):** `32`
- **Urgency accuracy:** `90.6%` (`0.9063`)
- **Critical cases missed:** `1`
- **Per-field accuracy:** Location `65.6%`, People count `75.0%`, Injuries `96.9%`, Resources `90.6%`
- **Hallucination rate (before / after quote check):** `0.0%` / `0.0%`

*(Run **Run Gemini + Fallback Eval** in the Trust Panel UI with `GEMINI_API_KEY` set in `.env.local` to benchmark live Gemini results side by side.)*

---

## Tools Used
- **Framework & Libraries:** Next.js 16.5 (App Router), React 19, TypeScript, Tailwind CSS, Zod, `@google/genai`, Leaflet + OpenStreetMap, Vitest.
- **AI Coding Tools:** Google Antigravity.

---

## Known Limitations
- **In-memory state & rate limit:** Queue items and the per-IP rate limiter are stored in memory (reset on page reload / server restart; not backed by a database).
- **Fallback multilingual coverage:** Keyword fallback handles common Hindi, Bengali (native & romanized), and English patterns, but struggles with non-ASCII native-script location/digit extraction compared to Gemini (as reflected in the `65.6%` fallback location accuracy above).
- **Voice input browser support:** Relies on browser `SpeechRecognition` / `webkitSpeechRecognition`, which is unavailable in some browsers and may send audio to the browser's online speech service.
- **Manual map pinning:** Operators must click the map to place verified pins; there is intentionally no automatic geocoding.

---

## Deployment
1. Set `GEMINI_API_KEY` and `GEMINI_MODEL` in your hosting provider's environment variables (e.g., Vercel Project Settings → Environment Variables).
2. Build and start:
   ```bash
   npm run build
   npm start
   ```
