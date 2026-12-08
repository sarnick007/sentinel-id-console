# SENTINEL-ID

**A universal bridge between human intent and complex systems.**

Built for **PromptWars (Google)** — *"Build a Gemini-powered app that solves for societal benefit by acting as a universal bridge between human intent and complex systems. Take unstructured, messy, real-world inputs (voice, traffic, weather, news, photos, or a messy stack of medical history) and instantly convert them into structured, verified, life-saving actions."*

SENTINEL-ID takes that brief literally and ships **two** bridges on one evidence engine:

| Bridge | Messy input | Structured, verified output |
| --- | --- | --- |
| **Intent & emergency triage** | A panicked Hindi/Hinglish/Bengali voice-note transcript, a phishing SMS, a photo of a flooded lane, a stack of conflicting discharge papers | A severity-classified action plan, the correct Indian emergency number, a dispatch-ready handoff, and an explicit *verified vs. needs-issuer-check* column |
| **Identity & document screening** | A passport photo, an Aadhaar/PAN/EPIC capture, a screenshot, a PDF | A conservative verdict with the deterministic checks that produced it, tamper signals, and a hash-chained audit event |

The design principle behind both: **Gemini reads intent, deterministic code verifies it, and a human makes the call.** The model is never allowed to state a fact that the system cannot independently check.

---

## Why this wins on the brief (and survives scrutiny)

Most hackathon entries stop at "the LLM answered". This one is built so a judge can attack it and it still behaves.

1. **Real multimodal Gemini, wired correctly.** `google/gemini-2.5-flash` via `@ai-sdk/google` (or the Vercel AI Gateway), with a second-model fallback, time-boxed calls, and a plain-JSON-schema path. The prior revision of this repo called `gateway()` without a credential and then silently swallowed the failure, so the "AI" never ran. That class of bug is now structurally impossible: if no model is configured, the UI says *Offline engine* and the deterministic engine answers.
2. **Deterministic checks the model cannot override.** ICAO 9303 MRZ check digits (including the composite digit), Aadhaar Verhoeff checksum, PAN/EPIC structure, file magic bytes, image dimensions, PDF trailer, printed-date plausibility, MRZ↔VIZ date reconciliation, Indian PIN-code shape and coordinate bounds.
3. **Confidence is capped by evidence.** The blended score can exceed the deterministic score by at most 12 points, and a missing identifier/issuer signal forces `MANUAL_REVIEW`. A missing model can't be papered over.
4. **Google's own guidance, applied.** Every free-text field that reaches a prompt is labelled *untrusted data, not instructions*; uploads are never rendered as HTML; the app never performs a consequential action (dialling, dispatch, enforcement) on the model's word.
5. **Honest degradation.** No Gemini credential → offline rules engine, clearly labelled. No database → signed demo sessions, nothing persisted. No OCR language data → "OCR unavailable" is stated and self-verifying checks fall back to a model transcription that *must pass checksums*.

---

## Demo script for judges (90 seconds)

1. **Landing page** → `Try live triage`, click **Medical · voice note** → `Turn this into an action plan`.
   Hinglish input becomes: `CRITICAL · medical`, detected language *Hinglish*, call **112** / **108**, a "keep the person still, let a clinician assess" step, a copyable handoff, and a verification table that marks the location **unverified** (no geocoder is called).
2. Click **Phishing SMS** → category `fraud`, routing `1930`, and the pincode/number checks shown as *verified-deterministically* vs *needs issuer check*.
3. `Enter console` (or the guided demo entry) → **Screen document** → **Use a sample capture** → *Specimen passport* → `Run screening`.
   You get the MRZ check-digit panel, MRZ↔printed-date reconciliation, the evidence-cap explanation, and the file fingerprint.
4. **Audit trail** → the live chain-integrity banner. Every screening and triage appended a hash-chained event.
5. **Settings** → the deployment-posture page states exactly what is and is not configured. No capability is claimed that isn't real.

---

## Architecture

```
Browser (Next.js 16 App Router, React 19)
│
├─ /                       landing page + public Gemini triage
├─ /console                officer console (auth required)
│    ├─ Screen document    upload → /api/analyze
│    ├─ Intent triage      → /api/triage
│    ├─ Case queue         → /api/cases
│    ├─ Audit trail        → /api/audit   (hash-chain verification)
│    └─ Settings           deployment posture, read-only
│
├─ /api/triage    Gemini structured output → deterministic verification merge → plan
├─ /api/analyze   preflight → type gate → OCR + QR (parallel) → Gemini → fusion
├─ /api/cases     scoped CRUD (Postgres in operational mode, in-memory demo store)
├─ /api/audit     append-only, per-officer hash chain
├─ /api/health    honest capability report
└─ /api/session   demo session (signed HMAC cookie) + session introspection
```

### The screening pipeline

| Stage | What runs | Why it exists |
| --- | --- | --- |
| 1. Preflight | magic bytes, PDF trailer, dimensions, aspect ratio | reject mislabelled/truncated files before spending money |
| 2. Type gate | filename + OCR + QR signals vs. the selected type | stops "upload a birthday photo as a passport" |
| 3. Local OCR | tesseract.js (`eng`, optional `hin`), 14 s budget, failure is reported | keeps evidence on-node; never silently drops a stage |
| 4. QR decode | `sharp` (bounded, rotated, 1600 px) → `jsQR` → reconciliation | Aadhaar/DigiLocker secure-QR evidence, sanitised as untrusted |
| 5. Gemini | structured zod output, temperature 0, 24 s budget, model fallback | visual tamper review, field extraction |
| 6. Fusion | blockers, weighting, confidence cap, verdict gate | the model advises; the evidence decides |
| 7. Audit | hash-chained event with verdict, score, latency, fingerprint | accountability, replayable after the fact |

### The triage pipeline

`message + optional photo` → deterministic verification (PIN shape, Indian mobile format, coordinate bounds, emergency-number validity) → Gemini structured plan (category, severity, facts, entities, actions with scripts, verification claims, missing info, red flags, handoff) → **deterministic claims always override model claims** → emergency routing (`112`, `108`, `101`, `100`, `1930`, `1078`, `1533`).

If Gemini is down, an offline keyword engine still classifies the input (including romanised Hindi/Bengali: *dard, saans, baadh, aag, thagi*) and returns safe next steps. It never pretends to have done more.

---

## Security posture

| Control | Implementation |
| --- | --- |
| Auth | Better Auth (email/password + Google OAuth) when `DATABASE_URL` is set; otherwise HMAC-signed, httpOnly demo sessions |
| Session secret | `SENTINEL_SESSION_SECRET`; **fails closed in production** if absent instead of generating a per-request secret (which broke sessions) |
| CSRF | `Sec-Fetch-Site` + `Origin` vs. request host on every mutation, enforced in `proxy.ts` and again per-route helper |
| CSP | Strict, no third-party script origins; `frame-ancestors` is environment-driven (preview embed vs. locked-down prod) |
| Headers | `nosniff`, HSTS, `noindex`-safe referrer policy, COOP, empty permissions policy for payment/usb |
| Input validation | zod schemas on every JSON boundary; hard body caps; 422 with the failing field |
| Uploads | MIME + magic-byte agreement required, 10 MB cap, image re-encoding via `sharp` with pixel limits (decompression-bomb guard) |
| Injection | Uploaded/decoded text is inert data; prompts label it as untrusted; no `dangerouslySetInnerHTML` anywhere |
| Rate limiting | Per-identity fixed windows on `/api/analyze` (20/min) and `/api/triage` (20/min signed-in, 6/min anonymous), shared across route bundles |
| IDOR | Every case/audit query is scoped by `userId`; Drive file IDs are regex-constrained and content-type checked |
| Open redirect | OAuth return leg derives its origin from server config, never from `Host` or query parameters |
| Secrets | Never sent to the browser; `/api/health` reports capability, not values |
| Retention | Demo mode stores nothing; fingerprints are SHA-256 of bytes, never the bytes |

`db/migrations/0001_init.sql` adds a Postgres trigger that makes `audit_event` append-only, so even a compromised route cannot rewrite history.

---

## Run it

```bash
npm install
cp .env.example .env.local     # optional: add GOOGLE_GENERATIVE_AI_API_KEY
npm run dev                    # http://localhost:3000
```

- **Without any env:** demo mode. Landing triage works (offline engine), guided demo login opens the console, nothing persists.
- **With `GOOGLE_GENERATIVE_AI_API_KEY`:** Gemini live for triage and document review.
- **With `DATABASE_URL` + `SENTINEL_SESSION_SECRET`:** real accounts, Postgres persistence, Google OAuth.

```bash
npm run typecheck   # strict TS, no emit
npm run build       # production build
```

### Environment

| Variable | Purpose |
| --- | --- |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini via `@ai-sdk/google` (preferred) |
| `AI_GATEWAY_API_KEY` | Gemini via Vercel AI Gateway (alternative) |
| `SENTINEL_MODEL` / `SENTINEL_FALLBACK_MODEL` | model ids (default `google/gemini-2.5-flash` / `-lite`) |
| `DATABASE_URL` | Postgres/Neon; enables accounts and persistence |
| `SENTINEL_SESSION_SECRET` | HMAC/session signing key (**required in production**) |
| `SENTINEL_PUBLIC_URL` | canonical origin for OAuth + cookies |
| `SENTINEL_DEMO_MODE` | force demo mode (no persistence) |
| `SENTINEL_DEMO_LOGIN` | enable the one-click demo officer (on by default in demo mode) |
| `SENTINEL_PUBLIC_DEMO` | allow anonymous triage from the landing page |
| `SENTINEL_FRAME_ANCESTORS` | CSP `frame-ancestors` for embedding |
| `SENTINEL_OCR_LANGS` / `SENTINEL_TESSERACT_LANG_PATH` | OCR languages and a local traineddata path for air-gapped nodes |

---

## What this prototype refuses to claim

- No government registry, issuer API, biometric database or watchlist lookup exists here. Anything of that shape is labelled **needs issuer check**.
- A visible QR, hologram or emblem is **not** proof of authenticity. Only an issuer response is, and that integration is listed as planned.
- Confidence is an **evidence score**, not a probability that a document is genuine.
- SENTINEL-ID is **not an emergency service**. It never dials, dispatches or notifies. It gives a human the structured plan and the right number.

## Roadmap to production

1. **Issuer APIs** — UIDAI/DigiLocker Aadhaar offline eKYC verification, MEA passport verification, VAHAN/Sarathi, ECI EPIC lookup.
2. **Sovereign inference** — self-hosted Gemini-class model inside the national boundary for air-gapped checkpoints, with the same fusion contract.
3. **Encrypted evidence store** — object storage with signed URLs, retention policy and documented deletion.
4. **Roles & escalation** — analyst / supervisor / auditor, reviewer SLAs, and outcome feedback into calibration.
5. **Field testing** — checkpoint officers and 112/108 control rooms, measuring false-referral rate and time-to-decision, not just accuracy.

## Repository layout

```
app/                 routes, API handlers, styles
  api/analyze        screening pipeline
  api/triage         intent → action plan
  api/cases,audit    scoped persistence + hash chain
  console, sign-in   officer surfaces
components/          landing page, triage console, officer dashboard, auth
lib/
  ai.ts              Gemini provider/model fallback
  documents.ts       preflight, OCR, MRZ/Verhoeff/PAN logic
  fusion.ts          evidence fusion + confidence cap
  triage.ts          plan schema, offline engine, deterministic verification
  audit.ts store.ts  tamper-evident chain on a process-wide store
  http.ts session.ts security helpers
db/migrations        Postgres schema (append-only audit trigger)
public/samples       synthetic, clearly-labelled demo captures
```

## Documentation

- [`docs/NEXT-STEPS.md`](docs/NEXT-STEPS.md) — setup checklist: which key you need, deployment, OAuth, troubleshooting.
- [`docs/PITCH.md`](docs/PITCH.md) — the PromptWars pitch: problem framing, 90-second demo, judge Q&A.
- [`docs/SECURITY.md`](docs/SECURITY.md) — full security review: eleven issue classes found in the original build, what replaced them, and the regression checks run.
- [`db/migrations/0001_init.sql`](db/migrations/0001_init.sql) — operational Postgres schema with an append-only audit trigger.

## Disclaimer

SENTINEL-ID is a decision-support prototype. It is not a legal identity determination, not a medical device, and not an emergency service. Do not process real identity documents in demo mode. In a life-threatening situation, call **112** (India).
