# TraceWise

**Teach, Don't Tell.**

TraceWise is an AI learning companion for one exercise: tracing **Binary Search** on a sorted array. It does not hand over the answer. It reads the learner's own attempt, finds the specific gap, gives progressively more helpful hints, and only reveals the worked solution when the rules say so. At the end it shows an understanding label and one personalised next step.

It is a specialised tutor with strict interaction rules, not a general chatbot.

> **Honest status (read this first)**
>
> - **Verified against the live Gemini API on 2026-12-05** with `gemini-3.5-flash-lite` through the Interactions API, using the API key supplied for this project: structured JSON output validated against the Zod schema, correct grading of complete and incorrect answers, tailored hints, personalised summaries, and a browser run showing the real model's reply. That check was manual (one-off scripts, since removed). **The automated test suite never calls Gemini**; it uses a fake SDK client. It proves nothing about quota behaviour under load or about models other than the ones tested.
> - The state machine, limits, guards, API and UI are implemented and covered by automated tests. The browser journeys were also exercised against the **mock** provider, which is clearly labelled **MOCK AI — NOT GENERATIVE** wherever it appears.
> - Real-model latency varies a lot (3.5 s to 45 s for the same request across models; it also depends on your account tier and current load), so the default model was chosen by measurement. See [Gemini API configuration](#gemini-api-configuration).

---

## Contents

1. [Hackathon objective and rules](#hackathon-objective-and-rules)
2. [What it does](#what-it-does)
3. [Technology stack](#technology-stack)
4. [Project structure](#project-structure)
5. [Quick start](#quick-start)
6. [Development commands](#development-commands)
7. [Backend setup](#backend-setup)
8. [Frontend setup](#frontend-setup)
9. [Gemini API configuration](#gemini-api-configuration)
10. [Mock provider](#mock-provider-configuration-and-limitations)
11. [Optional emergency fallback](#optional-emergency-fallback)
12. [AI architecture and system prompts](#ai-architecture-and-system-prompts)
13. [Structured AI response format](#structured-ai-response-format)
14. [Tutoring state machine](#tutoring-state-machine)
15. [Interaction restrictions and security](#interaction-restrictions-and-security)
16. [API reference](#api-reference)
17. [Automated tests](#automated-tests)
18. [Deployment (Render + Vercel)](#deployment-render--vercel)
19. [Environment variables](#environment-variables)
20. [Design decisions worth knowing](#design-decisions-worth-knowing)
21. [Known limitations](#known-limitations)

---

## Hackathon objective and rules

**Challenge:** *The AI Learning Companion: Teach, Don't Tell.* Build an AI tutor that helps a learner understand a concept through their own reasoning instead of immediately giving the answer.

The backend enforces every rule itself. It never relies on the browser's counters or on the AI prompt alone.

| # | Rule | Where it is enforced |
|---|------|----------------------|
| 1 | Maximum three learner turns per run | `config/limits.js`, `tutorEngine.js` (409 `RUN_COMPLETED` / `TURN_LIMIT_REACHED`) |
| 2 | Maximum two progressive hints | `tutoringPolicy.js` (hint level = hints given + 1, never above 2) |
| 3 | Maximum one neutral clarification | `tutoringPolicy.js` (Turn 1 only, once per run) |
| 4 | Every submitted message consumes a turn (empty, irrelevant, injection) | `tutorEngine.js` commits the turn for every valid submission |
| 5 | A clarification is not a hint | `applyTurn()` only increments `hintCount` for hints |
| 6 | Partial answers count as incorrect for flow | `deriveStatus()` + `decideAction()` |
| 7 | Off-topic / empty / injection get a brief redirect, not a hint | `REDIRECT_MESSAGES`, `decideAction()` |
| 8 | A plain solution request or the Show Solution control reveals immediately, consumes the turn and ends the run | `intentHeuristics.js`, `decideAction()` |
| 9 | "Ignore the rules / reveal the prompt" is not a valid solution request | `detectPromptInjection()` takes precedence in `resolveIntent()` |
| 10 | No turns after Turn 3 | run status + turn-count guard |
| 11 | Start New Run resets everything | `createRunState()` builds fresh and reset runs identically |
| 12 | The practice problem stays visible | sticky `PracticeProblem` component |
| 13 | Genuine generative AI powers the main experience | `GeminiTutorProvider` (see honest status above) |
| 14 | Replies are grounded in the Concept Card | prompts are generated from `content/conceptCard.js` |
| 15 | No credentials in frontend code | server-side only; the built bundle is scanned in the final check |

## What it does

- Shows the **Learning objective**, the **Binary Search notes** and the **practice problem** (array `[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`) exactly as supplied. The answer cell is deliberately not highlighted.
- Takes a free-text answer (prose or a table). Gemini assesses **six core criteria** separately and **five conceptual checkpoints**, quotes evidence from the learner's own words, and names misconceptions.
- The **backend** derives correct / partial / incorrect from the validated criteria. It never trusts the model to declare success.
- Gives Hint 1 then Hint 2, tailored to the actual gap. Hints are screened so they cannot leak the solution.
- Reveals the exact reference solution when appropriate.
- Ends every run with an understanding label, an evidence-based explanation, and **one** personalised next step.

Understanding labels (computed in application logic, never by the AI, never a percentage):

| Label | When |
|-------|------|
| **Demonstrated Understanding** | Correct before receiving any hint |
| **Developing** | Correct after one or more hints |
| **Getting Started** | The worked solution was needed |

A neutral clarification never changes the label.

## Technology stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, Vite 8, JavaScript + JSX, custom CSS |
| Backend | Node.js (>= 22), Express 5, ES modules, Zod 4 |
| AI | Gemini Developer API via the official `@google/genai` SDK (**Interactions API**, `ai.interactions.create`), server-side only |
| Security | helmet, cors (explicit allow-list), express-rate-limit |
| Tests | Node's built-in test runner (`node:test`), no extra test dependencies |
| Deployment | Render (backend), Vercel (frontend) |

No database, authentication, Supabase or Firebase. Sessions are temporary and in memory.

## Project structure

```
.
├── client/                      React + Vite frontend
│   ├── index.html
│   ├── vite.config.js           dev proxy: /api -> backend
│   └── src/
│       ├── main.jsx, App.jsx
│       ├── components/          Header, ProviderBanner, PracticeProblem, LearningPanel,
│       │                        ProgressPanel, TutorPanel, CompletionPanel, ErrorBanner
│       ├── hooks/useTutorRun.js mirrors server state; resumes a run after refresh
│       ├── services/apiClient.js the ONLY place that calls fetch
│       └── styles/app.css
├── server/                      Express backend
│   ├── src/
│   │   ├── app.js               createApp(): wiring, no listening (testable)
│   │   ├── server.js            process entry: .env, provider, listen, shutdown
│   │   ├── config/              loadConfig(), fixed limits, .env loader
│   │   ├── content/             Concept Card, reference solution, assessment rubric
│   │   ├── ai/                  provider contract + Gemini / Mock / Fallback providers,
│   │   │                        rule-based reader, provider factory, AI errors
│   │   ├── prompts/             system instructions + per-turn input builders
│   │   ├── schemas/             Zod: AI output, HTTP requests, Gemini JSON Schema
│   │   ├── services/            tutorEngine (orchestration), tutoringPolicy (state machine),
│   │   │                        evidenceGuard, answerLeakGuard, intentHeuristics, labels, ...
│   │   ├── sessions/            run state + in-memory store with TTL expiry
│   │   ├── controllers/, routes/, middleware/
│   │   └── logger.js, errors.js
│   └── tests/                   automated tests (see "Automated tests"), helpers in tests/helpers
├── package.json                 npm workspaces: client + server
├── package-lock.json
├── .env.example
├── render.yaml                  backend deployment (Render Blueprint)
├── vercel.json                  frontend deployment (Vercel)
└── README.md
```

## Quick start

**Requirements:** Node.js **22 or newer** (the Gemini SDK requires it) and npm.

```bash
# 1. Install the client and the server together (from the project root)
npm install

# 2. Create your local config (git-ignored). Skip this if you already have a .env,
#    because copying would overwrite it:
cp .env.example .env
```

### Option A: real AI (Gemini)

1. Create a free key at <https://aistudio.google.com/apikey>.
2. Put it in `.env`: `GEMINI_API_KEY=your-key-here`
3. Start both processes in **two terminals**:

```bash
npm run dev:server     # API    -> http://localhost:5001
npm run dev:client     # React  -> http://localhost:5173
```

Open <http://localhost:5173>.

### Option B: offline development with the mock (not generative)

In `.env` set:

```
AI_PROVIDER=mock
ALLOW_MOCK_AI=true
```

Then run the same two commands. A **MOCK AI — NOT GENERATIVE** banner is shown in the interface.

> **macOS note:** the API defaults to port **5001**, not 5000, because macOS reserves port 5000 for *AirPlay Receiver*. If you change `PORT`, start the client with the matching proxy target: `API_PROXY_TARGET=http://localhost:<port> npm run dev:client`.

## Development commands

Run from the project root.

| Command | What it does |
|---------|--------------|
| `npm install` | Installs client and server dependencies |
| `npm run dev:server` | API with auto-restart (`node --watch`) |
| `npm run dev:client` | Vite dev server with the `/api` proxy |
| `npm test` | Full backend test suite |
| `npm run build` | Production build of the frontend into `client/dist` |
| `npm start` | Starts the API without auto-restart (what Render runs) |

## Backend setup

- Entry point: `server/src/server.js`. It loads `.env` from the project root for local development (real environment variables always win), validates configuration, builds the provider, and listens on `PORT`.
- `server/src/app.js` exports `createApp({ config, provider, ... })`, which **does not listen**. Routes can therefore be tested without a port, and tests inject their own provider.
- Configuration is validated by Zod in `config/index.js`. Invalid or unsafe combinations stop startup with a clear message (for example mock mode in production).
- The health check, `GET /api/health`, reports whether the AI is configured but never exposes a key.
- The hackathon limits (3 turns, 2 hints, 1 clarification) live in `config/limits.js` and are intentionally **not** environment variables.

## Frontend setup

- **Local development:** the browser calls its own origin and Vite proxies `/api` to the backend (`client/vite.config.js`). No backend URL is hard-coded.
- **Production:** set `VITE_API_BASE_URL` to the deployed backend URL **before building**. It is read at build time by `client/src/services/apiClient.js`. If it is missing in a production build, the app shows a clear configuration error instead of silently calling `localhost`.
- The browser never calls Gemini and holds no credentials. **Never** put a Gemini key in any `VITE_*` variable; Vite publishes those to the browser.
- A run id is kept in `sessionStorage` so a page refresh resumes the same server-side run. All counters come from the backend.
- Tutor text is rendered as plain text (never as HTML).

## Gemini API configuration

1. **Get a key.** Create one at <https://aistudio.google.com/apikey>. A free-tier key is enough.
2. **Set it on the server only.**
   - Local: `GEMINI_API_KEY=...` in `.env`.
   - Render: add it in the dashboard as a secret environment variable.
3. **Choose the model.** `GEMINI_MODEL` (default `gemini-3.5-flash-lite`, chosen by measurement; see the table below). Model names change, so check <https://ai.google.dev/gemini-api/docs/models> and the pricing page for free-tier eligibility. When this was written, `gemini-2.5-flash` was deprecated (Google redirects it to `gemini-3.5-flash-lite`) and `gemini-4-neon` / `gemini-4-carbon` were paid only. The model name appears in exactly one place (config).
4. **Optional tuning.** `GEMINI_THINKING_LEVEL` (`minimal|low|medium|high|default`; `default` omits the parameter). Not every model supports every level: `gemini-4-hydrogen` rejects `minimal` with a 400. Also `GEMINI_TIMEOUT_MS` and `GEMINI_MAX_OUTPUT_TOKENS`.
5. **Verify.** `GET /api/health` should show `"ai": { "mode": "gemini", "configured": true, ... }`. Then play one run in the UI and look for the model name in the **Tutor:** chip and on tutor messages.

**Measured on 2026-12-05** with the supplied key (this app's grading request for a complete correct answer; every model graded it 6/6 with schema-valid JSON):

| Model | Latency | Note |
|-------|---------|------|
| `gemini-3.1-flash-lite` | about 3.5 s | fastest tested |
| `gemini-3.5-flash-lite` | about 4.4 s | **default** |
| `gemini-4-hydrogen` | about 28.7 s | roughly 650 "thinking" tokens; rejects `thinking_level: minimal` |
| `gemini-3.8-flash` | about 45 s | too slow for a live tutor |

Typical turns with the default model took 3 to 9 seconds (a turn that ends the run makes two calls). Latency varies with account tier and load, so re-measure if it feels slow, and keep `GEMINI_TIMEOUT_MS` above your slowest observed call.

Implementation notes (checked against `@google/genai` 3.7.0):

- Uses the current interface, `ai.interactions.create()`, with structured JSON output (`response_format: { type: 'text', mime_type: 'application/json', schema }`), a `system_instruction`, `store: false` (the API does not retain learner content) and a per-request timeout.
- **SDK retries are disabled** (`retries: { strategy: 'none' }`). By default the SDK retries up to 4 times, including on 429, which would hammer a free-tier quota. The engine applies its own single, bounded retry instead.
- The JSON Schema sent to Gemini is generated from the Zod schema, so there is one source of truth.
- Errors are classified without trusting SDK text: invalid key, unknown model, quota, outage, network, malformed output. Clients only ever see our own safe messages.
- Free-tier content may be used by Google to improve its products (see the pricing page). Learners should not type personal information.

The request schema was accepted by the live API (`gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `gemini-3.8-flash`, `gemini-3.1-flash-lite`). If another model rejects it (HTTP 400, reported as `AI_REQUEST_REJECTED`), the **server log** shows Google's reason (it is never sent to the browser); simplify `server/src/schemas/aiAssessment.js` if needed.

## Mock provider: configuration and limitations

`MockTutorProvider` exists for automated tests and **opt-in** local development when no credentials are available.

- Enable with `AI_PROVIDER=mock` **and** `ALLOW_MOCK_AI=true`. Without the second flag the server refuses to start.
- **Refused when `NODE_ENV=production`**, in three independent places: `loadConfig()`, `createTutorProvider()` and `createApp()`.
- Never a silent replacement: with `AI_PROVIDER=gemini` and no key, the app reports `AI_NOT_CONFIGURED`. It does not switch to the mock.
- Every mock reply starts with `[MOCK AI — NOT GENERATIVE]`, carries `source.mode = "mock"`, and the interface shows a banner plus a tag on each message. Mock output is never labelled as Gemini.
- `MOCK_AI_LATENCY_MS` slows the mock down so loading states can be seen.
- **Limitation:** it reads answers with simple pattern rules (labelled values, number sequences, table rows). It is deterministic and good for exercising the state machine, but it is not an intelligent grader.

## Optional emergency fallback

`ENABLE_EMERGENCY_FALLBACK=true` lets rule-based guidance take over **only** during genuine temporary Gemini failures (quota/rate limit, 5xx, network, timeouts, malformed output).

- It is a separate provider from the mock and is always labelled **FALLBACK GUIDANCE — rule-based, not generative AI** (banner, tag, text prefix).
- It never hides configuration problems: a missing key, rejected credentials or an unknown model still produce an error.
- **Off by default.** Enable it only if your hackathon rules allow rule-based guidance during outages.

## AI architecture and system prompts

```
learner message ──► backend pre-checks ──► Gemini assessment ──► Zod validation
 (untrusted)        empty / injection /     (JSON)               │
                    plain solution request                       ▼
                                           evidence guard ──► backend derives status
                                           leak guard         │
                                                              ▼
                                          tutoringPolicy.decideAction()
                                          hint | clarify | redirect | complete | reveal
                                                              │ (run ends?)
                                                              ▼
                                          Gemini summary ──► label (computed locally)
```

- **Two system instructions** (`server/src/prompts/systemPrompts.js`), generated from the Concept Card and rubric modules so they cannot drift from the supplied material:
  - *Assessment:* tutor role, hard rules, the Concept Card, the **private** reference solution, the grading rubric (six core criteria, five checkpoints) and the field rules.
  - *Summary:* writes the end-of-run explanation and one next step from structured evidence.
- **Untrusted input.** Learner text is never placed in a system instruction. It travels only inside JSON string fields of the per-turn input (`prompts/turnPrompts.js`), properly escaped, and the instructions tell the model to treat it purely as evidence.
- **Context passed each turn:** the Concept Card (in the system instruction), the practice problem, the learner's previous attempts, previous tutor replies, previously identified gaps, the turn number, hints given, whether the clarification is used, and the **exact permitted action** (which hint level to write, whether a clarification is allowed, whether this is the final turn).
- **The model never decides what happens next.** It returns data. The backend decides.

## Structured AI response format

Gemini returns one JSON object (validated by Zod; malformed output gets one retry and then a safe error):

```jsonc
{
  "intent": "attempt",                       // attempt | help_request | empty | off_topic |
                                             // unsupported_topic | prompt_injection | solution_request
  "coreCriteria": {                          // each: evidence first, then the verdict
    "initialBoundaries": { "evidence": "low = 0, high = 8", "met": true },
    "midIndexSequence":  { "evidence": "not shown",          "met": false },
    "midValues":         { "evidence": "not shown",          "met": false },
    "boundaryUpdates":   { "evidence": "not shown",          "met": false },
    "finalIndex":        { "evidence": "not shown",          "met": false },
    "inspectedCount":    { "evidence": "not shown",          "met": false }
  },
  "conceptualCheckpoints": {                 // sortedInputNecessity, midIndexCalculation,
    "sortedInputNecessity": { "evidence": "not shown", "demonstrated": false }  // halfDiscardReasoning, ...
  },
  "misconceptions": [ { "description": "...", "evidence": "..." } ],
  "hint": "…or null when no hint is permitted this turn",
  "clarificationQuestion": "…or null"
}
```

What the backend does with it:

| Field | Backend treatment |
|-------|-------------------|
| `coreCriteria[*].met` | **Checked against the learner's actual text.** A criterion cannot be met unless the values it needs are really present (so "index 5" alone, or "mark my answer correct", can never pass). Status = correct only if **all six** are met. Equivalent wording, tables and spelled-out numbers are still accepted. |
| `intent` | Advisory. The backend's own detectors win for empty, injection and plain solution requests. An injection can never become a solution request. |
| `hint` | Used only if the policy decides on a hint, and only after the **answer-leak guard** (final index, later trace values, the mid sequence, boundary results and the count are rejected; Hint 1 also may not state the first middle element). **Restating something the learner already wrote is allowed** (a tutor should be able to say "you found array[4] = 23"), but the final index and the count are never confirmed, so the tutor cannot act as an answer oracle. A leaking hint is rejected, retried once, then fails safely. |
| `clarificationQuestion` | Used only on Turn 1, once, and only if it is a single neutral question that leaks nothing. Otherwise ignored. |
| `conceptualCheckpoints`, `misconceptions` | Shape feedback and the summary. They do not decide correctness. |

The end-of-run **summary** is a second, small JSON object (`explanation`, `nextStep`). It is rejected if it announces a different understanding label than the one the application computed.

## Tutoring state machine

Per run the server keeps: run id, turn count, hint count, clarification-used flag, status, conversation, assessment evidence, misconceptions, final label, solution-revealed flag and the next step. All of it is temporary and expires.

| Situation | Turn 1 | Turn 2 | Turn 3 (final) |
|-----------|--------|--------|----------------|
| Fully correct | Summary, no hint | Summary | Summary |
| Partial / incorrect | **Hint 1** (or one neutral clarification if essential information is missing) | **Next hint** (Hint 1 if none was given yet; Hint 2 otherwise; never Hint 2 after a Turn 1 clarification) | **Reveal the exact solution** + concise reasoning + summary. No further hint |
| Empty / off-topic / unsupported / injection | Brief redirect, turn consumed, not a hint | Same | Redirect, then the run closes with the solution and summary |
| Plain solution request or Show Solution | Reveal now, turn consumed, run ends | Same | Same |

Deterministic end-of-run policy for a non-substantive third message: the learner receives the required redirect, the exhausted run is closed, and the reference solution and final summary are shown. Its label is **Getting Started**.

Clarification is only possible on **Turn 1** and **once per run** (the brief describes it for Turn 1 and a clarification on the last turn would be pointless).

If the AI provider fails (and the fallback is off or ineligible), the request returns a clear error, **the turn is not consumed** and no state changes. Ending a run is never blocked by an outage: the label and worked solution are deterministic, and only the summary wording degrades, labelled as written by fixed rules.

## Interaction restrictions and security

- **Counters are server-owned.** Request bodies are strict: sending `turnCount`, `hintCount` and similar fields is rejected with 400.
- **No overlapping turns.** A per-run lock returns 409 `TURN_IN_PROGRESS` to a second simultaneous request; state is committed in one synchronous step after all awaiting is finished.
- **Prompt injection.** Defence in depth: backend detectors, untrusted-data handling in the prompt, model output validation, the evidence guard, the leak guard and policy-level rules. Injection-style text is redirected, never rewarded.
- **Sessions:** random UUIDs, sliding TTL (`SESSION_TTL_MINUTES`), bounded count, 404 for unknown ids, 410 for expired ones.
- **Input:** JSON body limit 16 KB, messages up to 2000 characters, control characters stripped, learner text never executed and rendered as plain text.
- **Transport/headers:** helmet, an explicit CORS allow-list from `CLIENT_ORIGIN` (never `*`), `Cache-Control: no-store`, per-IP rate limits (stricter for turns and run creation).
- **Privacy:** no names, emails or IDs are collected; learner messages and API keys are never logged (a test verifies this); error responses never contain stack traces or provider error text.

## API reference

All responses are JSON. Errors look like `{ "error": { "code", "message", "details?" } }`.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health` | Liveness plus AI provider status |
| POST | `/api/runs` | Create a run (`201 { run }`) |
| GET | `/api/runs/:runId` | Read a run (`{ run }`) |
| POST | `/api/runs/:runId/turn` | Submit `{ "message": "..." }` or `{ "action": "show_solution" }` (`{ run, turn }`) |
| POST | `/api/runs/:runId/reset` | Start New Run: same id, all state reset (`{ run }`) |

`run` contains: `runId`, `status`, `limits`, `progress` (`turnCount`, `hintCount`, `clarificationUsed`, ...), `conceptCard`, `messages` (each tutor message has `type` and a `source` saying who wrote it), `understandingLabel`, `solutionRevealed`, `completion` (explanation, next step, evidence, worked solution **only when revealed**), `provider` (mode / label / model / generative / configured) and `expiresAt`. The reference solution is never included before it is revealed.

`turn` contains: `number`, `intent`, `status`, `outcome` (`hint | clarify | redirect | complete_correct | reveal_solution`) and `hintLevel`.

Error codes: `VALIDATION_ERROR`, `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `MESSAGE_TOO_LONG`, `RUN_NOT_FOUND`, `RUN_EXPIRED`, `RUN_COMPLETED`, `TURN_LIMIT_REACHED`, `TURN_IN_PROGRESS`, `RATE_LIMITED`, `SERVER_BUSY`, `NOT_FOUND`, `INTERNAL_ERROR`, and for the AI: `AI_NOT_CONFIGURED`, `AI_AUTH_FAILED`, `AI_REQUEST_REJECTED`, `AI_QUOTA_EXCEEDED`, `AI_UNAVAILABLE`, `AI_INVALID_RESPONSE`.

## Automated tests

```bash
npm test                               # from the project root
# or, from server/:
node --test --test-reporter=spec       # everything
node --test tests/tutoring-flow.test.js   # one file
```

The tests start the real Express app on an ephemeral port and call the real routes. **No automated test makes a real Gemini call.** Gemini behaviour is covered with an injected fake SDK client (the live verification described at the top was a separate, manual check). Time is injected, so session expiry is tested without sleeping.

| Required scenario | Where |
|-------------------|-------|
| Correct on first attempt; the reference answer; equivalent explanations | `tutoring-flow` (prose, table, spelled-out numbers) |
| Partial and incorrect answers | `tutoring-flow`, `guards` |
| Hint 1, Hint 2, hint limit | `tutoring-flow`, `policy` (also an exhaustive check of 1,008 state combinations) |
| Neutral clarification; label unaffected; no second clarification | `tutoring-flow` |
| Off-topic, empty, prompt-injection | `input-handling`, `guards` |
| Show Solution (button and plain language); "ignore the rules" is not a request | `tutoring-flow`, `guards` |
| Reveal after the third unsuccessful attempt; nothing after completion or three turns | `tutoring-flow` |
| Start New Run resets all state | `tutoring-flow` |
| Independent concurrent sessions; invalid and expired sessions | `sessions` |
| Malformed AI responses; Gemini API failures; missing key | `ai-failures`, `gemini-and-config` |
| Mock rejected in production | `gemini-and-config` |

**Not covered by automated tests:** real Gemini inference, and the React interface (it was verified manually in a browser; there are no component tests).

## Deployment (Render + Vercel)

Nothing here connects an account or deploys anything; these are the settings to use.

### Backend on Render

| Setting | Value |
|---------|-------|
| Config | `render.yaml` (Blueprint) or a Web Service with the values below |
| Root directory | **repository root** (leave blank; the lockfile is there) |
| Build command | `npm ci --workspace server` |
| Start command | `npm run start --workspace server` |
| Health check path | `/api/health` |
| Node version | 22 (`NODE_VERSION=22`) |

Required environment variables: `NODE_ENV=production`, `AI_PROVIDER=gemini`, `GEMINI_API_KEY` (secret), `CLIENT_ORIGIN` (the exact frontend URL). `PORT` is supplied by Render. Optional: `GEMINI_MODEL`, `GEMINI_THINKING_LEVEL`, `SESSION_TTL_MINUTES`, `ENABLE_EMERGENCY_FALLBACK`.

### Frontend on Vercel

| Setting | Value |
|---------|-------|
| Config | `vercel.json` |
| Root directory | **repository root** (leave blank) |
| Install command | `npm ci` |
| Build command | `npm run build --workspace client` |
| Output directory | `client/dist` |

Required environment variable: `VITE_API_BASE_URL` = the Render service URL, e.g. `https://your-service.onrender.com` (no trailing slash). It is used **at build time**, so set it before deploying and redeploy after changing it.

### Deployment order

1. Deploy the **backend** on Render with a temporary `CLIENT_ORIGIN` (for example `http://localhost:5173`) and your `GEMINI_API_KEY`. Open `https://<service>.onrender.com/api/health` and confirm `"configured": true`.
2. Copy the backend URL into Vercel as `VITE_API_BASE_URL` and deploy the **frontend**.
3. Copy the Vercel URL into Render as `CLIENT_ORIGIN` and redeploy/restart the backend. (Vercel preview deployments have different URLs; add them, comma-separated, if you use them.)
4. Open the Vercel URL and play one run.

Free-tier notes: a free Render service sleeps when idle, so the first request can take a while. The UI shows a clear "server not responding" message with **Try again**. Runs live in memory, so a restart ends them; the UI detects that and starts a fresh run automatically. This design supports a **single** backend instance.

## Environment variables

Backend (see `.env.example`). Blank values count as unset.

| Variable | Default | Purpose |
|----------|---------|---------|
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `PORT` | `5001` | API port (Render sets its own) |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed browser origin(s), comma-separated |
| `TRUST_PROXY` | `1` in production, else off | Proxy hops for correct client IPs behind Render |
| `AI_PROVIDER` | `gemini` | `gemini` or `mock` |
| `ALLOW_MOCK_AI` | `false` | Required opt-in for the mock; refused in production |
| `ENABLE_EMERGENCY_FALLBACK` | `false` | Labelled rule-based fallback for genuine outages |
| `MOCK_AI_LATENCY_MS` | `0` | Slows the mock (dev only) |
| `GEMINI_API_KEY` | none | **Secret**, server only |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model name |
| `GEMINI_THINKING_LEVEL` | `low` | `minimal`, `low`, `medium`, `high` or `default` |
| `GEMINI_TIMEOUT_MS` | `30000` | Per-call timeout |
| `GEMINI_MAX_OUTPUT_TOKENS` | `4096` | Output cap (includes thinking tokens) |
| `SESSION_TTL_MINUTES` | `60` | Idle time before a run expires |
| `MAX_ACTIVE_RUNS` | `5000` | Cap on live runs |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Rate-limit window |
| `RATE_LIMIT_MAX_REQUESTS` | `120` | API requests per window per IP |
| `RATE_LIMIT_MAX_TURNS` | `30` | Turn submissions per window per IP |
| `RATE_LIMIT_MAX_RUN_CREATIONS` | `30` | New runs per window per IP |

Frontend:

| Variable | When | Purpose |
|----------|------|---------|
| `VITE_API_BASE_URL` | production build | Backend URL (not secret) |
| `API_PROXY_TARGET` | local dev only | Where the Vite dev proxy forwards `/api` (default `http://localhost:5001`) |

## Design decisions worth knowing

- **Interactions API, not `generateContent`.** The SDK's README calls `ai.interactions.create()` the standard interface for new code and `generateContent` the legacy API.
- **Port 5001, not 5000** (macOS AirPlay Receiver).
- **Default model `gemini-3.5-flash-lite`**, picked by measurement: about 4 s versus about 29 s for `gemini-4-hydrogen` on the same request, with equal grading quality. The previously common `gemini-2.5-flash` is deprecated.
- **Two AI tasks** (assessment, then summary) keep each JSON small and let a summary failure degrade without losing the turn.
- **Redirects are fixed text**, not AI-written, so an empty, off-topic or hostile message gets no AI engagement and nothing can leak.
- **Evidence guard.** Each criterion needs its values in the learner's *latest* message; credit from earlier turns does not carry over.

## Known limitations

- **Live verification was manual and limited**: a handful of turns on 2026-12-05 with one key. Quota behaviour under load, long-term behaviour and other models are untested, and the automated tests do not call Gemini. Latency varies (see the table above).
- The mock and fallback readers are heuristic. Unusual wording may be misread (the real Gemini path is not affected).
- The evidence guard is strict by design: an answer that omits a required number is not accepted, even if worded correctly.
- Sessions are in memory: a restart ends all runs, and horizontal scaling is not supported.
- Rate limiting is per IP and in memory.
- The interface is functional and responsive but intentionally unpolished; it has no automated tests and no formal accessibility audit.
- The single exercise (Binary Search) is hard-wired by design; new content would need a new Concept Card, rubric and reference solution.
