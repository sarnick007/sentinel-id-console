# SENTINEL-ID

**Turn messy, real-world input into verified action — and show your work.**

SENTINEL-ID is an evidence-first decision-support platform: three surfaces, one
engine.

| Workflow | Messy input | Structured, verified output |
| --- | --- | --- |
| **Document forgery analysis** | passport, Aadhaar, PAN, EPIC, licence or certificate; photo, screenshot or PDF | forgery verdict, technique detected, per-check pass/fail with plain-language reasons, next action, document hash |
| **Public checker** (`/check`) | the same, with no account and no model spend | a plain-language answer in Hindi and English, with an explicit "what this cannot tell you" |
| **Intent triage** | voice-note transcript, Hinglish narration, phishing forward, photo, messy medical papers | severity, category, correct service and number, dispatch-ready handoff, verified vs. *needs issuer check* claims |

The design principle behind all three: **the assist model reads intent, deterministic
code verifies it, and a human makes the call.** The model is never allowed to
state a fact the system cannot independently check.

Commercial surfaces (pricing, plans, metering, API keys, billing) are part of the
product, not a separate site. See [`docs/SAAS.md`](docs/SAAS.md).

---

## Why it holds up under scrutiny

1. **File-level forensics, in code.** JPEG quantisation tables and segment chains (re-encoding), EXIF/PNG/WebP editor signatures (which program last saved the file), PDF incremental revisions and active content (a certificate edited after issue), appended payloads and polyglot files (malware carriage), screen-capture geometry, and workspace-scoped duplicate / near-duplicate reuse. None of it asks a model anything.
2. **Deterministic checks the model cannot override.** ICAO 9303 MRZ check digits
   (including the composite digit), Aadhaar Verhoeff, PAN/EPIC structure, file
   magic bytes, image dimensions, PDF trailer, printed-date plausibility, MRZ↔VIZ
   date reconciliation, Indian PIN-code shape, coordinate bounds.
3. **Confidence is capped by evidence.** The blended score may exceed the
   deterministic score by at most 12 points, and a missing identifier or issuer
   signal forces `MANUAL_REVIEW`.
4. **Prompt-injection resistant by construction.** Free text reaching the model is
   labelled untrusted data; uploads are never rendered as HTML; no consequential
   action (dialling, dispatch, enforcement) is ever taken on a model's word.
5. **Honest degradation.** No model credential → offline rules engine, labelled in
   the UI with the reason. No database → signed demo sessions, nothing persisted,
   and the sign-in page says so instead of offering a form that cannot work. No
   provider credential → that provider is absent from the page, not a dead button.
   No OCR language data → the limitation is stated and self-verifying checks still
   run on a model transcription that *must* pass its checksum.
6. **Tamper-evident audit.** Every screening, triage, case change, invite, plan
   change and key event appends a hash-chained entry that can be re-verified.

Deeper detail: [`docs/SECURITY.md`](docs/SECURITY.md) · [`docs/SAAS.md`](docs/SAAS.md).

---

## Commercial model (implemented, not aspirational)

Priced in rupees, for Indian budgets. Prices exclude 18% GST; a GSTIN invoice is issued on request.

| Plan | Price | Seats | Screenings | Triages | API calls | Retention |
| --- | --- | --- | --- | --- | --- | --- |
| Pilot | free 30 days | 2 | 100/mo | 300/mo | 1,000/mo | session only |
| Desk | ₹499/mo | 5 | 1,500/mo | 6,000/mo | 25,000/mo | 90 days |
| Institution | ₹2,499/mo | 25 | 12,000/mo | 40,000/mo | 2,00,000/mo | 180 days |
| Sovereign | from ₹1,49,000/yr | unlimited | negotiated | negotiated | negotiated | up to 365 days |

At full volume the Desk plan works out to roughly **₹0.07 per case** — the pricing
page does that arithmetic for a finance officer, including the cost of one bad case.

Limits live in `lib/plans.ts` and are enforced **before model spend**:
an exhausted allowance returns `402 PLAN_QUOTA_EXCEEDED` with the limit named.
There is no card processor in this build — a plan change is a provisioning event
with `billing.status: pending-payment`, and `docs/SAAS.md` §4 describes exactly
what the real integration must add.

```bash
# no account needed at all:
open http://localhost:3000/check

# or issue a workspace key in Billing & usage, then:
curl -X POST http://localhost:3000/api/triage \
  -H "Authorization: Bearer snl_live_…" \
  -F 'message=my father has chest pain and cannot breathe near Howrah station'
```

---

## Routes

| Route | Purpose |
| --- | --- |
| `/` | marketing page, live triage widget, citizen band, pricing, developer section |
| `/check` | **free public document checker** — no account, Hindi + English, same forgery engine |
| `/pricing` | full plan comparison, procurement FAQ |
| `/sign-up`, `/sign-in` | choose *new workspace* or *existing account*, then work email or any configured provider (or the instant demo workspace) |
| `/console` | screening, triage, case queue, audit trail, **billing & usage**, **team & API**, settings |
| `/api/analyze` | document screening (session or Bearer key) |
| `/api/analyze/layman` | public checker (no account, per-IP rate limit, no model spend) |
| `/api/triage` | intent triage (session, Bearer key, or rate-limited anonymous) |
| `/api/workspace` | workspace snapshot: plan, quotas, usage, members, keys |
| `/api/workspace/plan` · `/members` · `/keys` | plan changes, seats, scoped API keys |
| `/api/health` · `/api/capabilities` | honest capability report — never advertises what is not configured; no model ids or vendor names in the body |
| `/api/doctor` | per-variable deployment diagnosis: is it present, is it usable, what breaks without it, how to fix it — never a value |
| `/api/auth/*` | session and provider callbacks; `503` with a named reason when accounts are unconfigured or the database is unreachable |

---

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

No environment variables are required: the app boots in demo mode with a
deterministic engine, an in-memory workspace and signed non-persistent sessions.

To enable live model behaviour:

```bash
cp .env.example .env.local
# set GOOGLE_GENERATIVE_AI_API_KEY (or AI_GATEWAY_API_KEY) to any supported key
```

The deployment names no model provider in the UI on purpose — swap providers,
regions or a self-hosted endpoint without the website becoming wrong.
Set `SENTINEL_MODEL_VERBOSE=true` on an operator box to expose the resolved model
chain in `/api/health`.

Social sign-in needs a database. With `DATABASE_URL` and a session secret set, every
provider whose `*_CLIENT_ID` **and** `*_CLIENT_SECRET` are present appears on
`/sign-in` and `/sign-up`; a provider missing either value is simply absent rather
than broken. Nothing else has to be configured to keep the app working.

```bash
curl -s http://localhost:3000/api/doctor | jq .headline
# "No misconfiguration found. This deployment is running in demo mode and every
#  unset variable below is optional."
```

Full setup and deployment: [`docs/NEXT-STEPS.md`](docs/NEXT-STEPS.md).
Sign-in providers and the Vercel "Needs Attention" badges:
[`docs/SIGN-IN-AND-ENV.md`](docs/SIGN-IN-AND-ENV.md) — the short version is
`curl -s <your-domain>/api/doctor`, which reports per variable whether it is set,
usable, and what breaks without it (never a value).

---

## Verify it

```bash
npm run typecheck && npm run build
npm run test:unit          # 123 assertions, no server, ~3s (Vitest)
npm run test:forensics     # 19 parser-conformance assertions (tsx)
npm start -- --port 3400 & # then, in another shell:
npm run test:e2e           # 116 end-to-end assertions against the live server
```

`npm test` runs the unit suite; `npm run test:e2e` runs the live-server suite
(they are separate on purpose — one must be runnable in 2 seconds on every save,
the other proves the deployed behaviour).

**What the 123 unit tests cover** (`tests/`):

| File | Proves |
| --- | --- |
| `validation.test.ts` (23) | Magic-byte sniffing rejects a renamed script, GIF, SVG, ZIP; 10 MB cap; preflight flags a truncated PDF and a crop; Aadhaar Verhoeff and ICAO 9303 MRZ check digits (with a generated, checksum-correct MRZ) |
| `forensics.test.ts` (23) | EXIF/PNG editor signatures, appended payloads, PDF revision escalation to the strongest band, polyglots, screen geometry, duplicate and near-duplicate reuse scoped per workspace, and the plain-language translation never claiming authenticity |
| `fusion.test.ts` (10) | The evidence ceiling: a model cannot reach GENUINE past a failed identifier check, a strong forensic band caps confidence at 30, two high signals force *do not accept* with no model at all, and degradation is reported rather than hidden |
| `model-contract.test.ts` (9) | Structured-output parsing rejects out-of-enum verdicts, out-of-range confidence, unbounded field lists and oversized strings; provider failures are classified (auth/quota/model/region/network/timeout) without leaking key material |
| `vision.test.ts` (12) | The Cloud Vision adapter returns text or `null` — never throws — on every failure path, and sends nothing identifying |
| `oauth.test.ts` (13) | A provider is offered only when both halves of its credential pair are non-empty; the callback URI is derived from the deployment URL exactly once; labels and ids stay stable |
| `doctor.test.ts` (10) | A working demo deployment reports **clean**; a half-configured pair is named precisely; a variable nothing reads is `unused`, not an error; no value ever appears in the report |
| `auth-errors.test.ts` (10) | An unreachable database yields `503 DATABASE_UNREACHABLE` with a hint and one structured log line carrying no connection string — not the bare `500` this used to return; unrecognised errors still rethrow |
| `accessibility.test.ts` (13) | Every icon-only button has an accessible name, the upload zone and radiogroup are labelled, the reasoning panel is a proper disclosure, focus rings exist, reduced-motion is honoured, the sign-in choice is `aria-pressed` and not colour-coded |

CI (`.github/workflows/ci.yml`) runs two jobs with **no external credentials**:

- `verify` — typecheck, **unit tests**, build, boot, health, triage, 401 on
  `/api/cases`, 403 on cross-site demo login.
- `demo_workspace` — provision a workspace, issue an API key, triage over Bearer
  auth, 401 on an invalid key, force the free plan and assert the billing gate
  returns **402** (not 500), 403 on a cross-site plan change, run the full
  **116-assertion edge-case suite**, and grep every public page for vendor leakage.

The live suite covers thirteen sections, including the configuration doctor (it
must call a working demo deployment clean, and must never echo a value) and the
sign-in surface (a provider button may only appear when `/api/capabilities` says
that provider is configured, and no client secret may reach the HTML).

---

## Layout

```
app/                       routes; api/analyze (+ /layman, /sample), capabilities,
                           doctor, workspace, triage, health, audit, cases,
                           session, auth
components/                document-check (citizen flow), reasoning-panel,
                           officer-dashboard, triage-console, billing-console,
                           auth-form (+ provider-buttons), landing-page,
                           site-header/footer, theme
lib/
  ├─ forensics.ts          file-level forgery parsers + report + layman translation
  ├─ fusion.ts             the evidence ceiling (model advises, evidence decides)
  ├─ ai.ts                 provider-agnostic structured generation + failure signals
  ├─ documents.ts          validation, OCR, deterministic Indian-ID checks
  ├─ oauth.ts              provider catalogue; a provider is enabled iff both
  │                        halves of its credential pair are present
  ├─ auth.ts               session config, account linking, trusted origins
  ├─ env.ts                one runtime-config object the UI and APIs both read
  ├─ workspace.ts          metering, API keys, plan gates, guest workspaces
  ├─ plans.ts              India/INR catalogue
  ├─ tiers.ts              simple / officer / expert copy (bilingual)
  ├─ services/vision.ts    Google Cloud Vision OCR adapter (optional)
  ├─ services/samples.ts   one-click sample cases, generated in code
  └─ client/image-prep.ts  in-browser downscale before upload
tests/                     123 Vitest assertions (unit, no server)
scripts/                   edge-cases.mjs (116 live), forensics-selftest,
                           fixtures.mjs (synthetic documents)
db/migrations/             0001_init.sql (operational schema)
docs/                      PITCH, SECURITY, SAAS, BUSINESS, DEMO-SCRIPT,
                           NEXT-STEPS, EVALUATION, SIGN-IN-AND-ENV
```

### Data flow for one screening

1. **Browser** validates type/size, downscales to ~2000px, posts multipart.
2. **Route** re-validates into a real screening contract, enforces quota and the
   per-IP rate limit *before* any paid call.
3. **Preflight** sniffs magic bytes, reads dimensions, rejects a type mismatch.
4. **OCR** runs on-node (Tesseract) and — when configured — Cloud Vision in
   parallel; the better read wins and the winner is reported.
5. **File forensics** run on the raw bytes: editors, revisions, polyglots,
   duplicates. Deterministic, synchronous, no model.
6. **Assist model** optionally reviews the visual evidence; it can add at most
   12 points of confidence and can never create a GENUINE verdict alone.
7. **Fusion** applies the ceiling, produces the verdict, risk and reasons.
8. **Response** carries the evidence, the plain-language card, a
   "how this was decided" trail and `humanDecisionRequired: true`.

---

## Google Cloud / Google Workspace integration

Three integrations, each optional, each reported honestly by
`GET /api/capabilities` and `/api/health` so the UI never implies a stage ran
that this deployment cannot run.

| Integration | What it does | Credential | Without it |
| --- | --- | --- | --- |
| **Gemini (assist model)** | Visual review of the document, structured JSON output via a schema; transcription fallback when local OCR is weak | `GOOGLE_GENERATIVE_AI_API_KEY` | Deterministic + forensic pipeline only; every result says so |
| **Cloud Vision OCR** | `DOCUMENT_TEXT_DETECTION` in parallel with on-node OCR; the better read wins, with Indian-language hints | `GOOGLE_VISION_API_KEY` | On-node Tesseract only |
| **Social sign-in** | Google, Microsoft, GitHub, Apple, LinkedIn, GitLab, Slack, Discord or Facebook — any provider whose credentials are present. One question up front ("I'm new here" / "I have an account"), and a verified email links a second provider to the same workspace | `<PROVIDER>_CLIENT_ID` + `_CLIENT_SECRET` (+ Postgres) | Email sign-in, or the one-click demo workspace |

Everything is designed to be **removable**: with no Google credential at all the
product still screens documents and triages intent, and the interface states what
did not run. That is why the demo is credible without a billing account, and why
no vendor name appears on a public page.

The model is asked for structured output (`Output.object` with a Zod schema and
the JSON-schema response mode), so a hallucinated shape is rejected before it
reaches fusion — see `tests/model-contract.test.ts`.

Configuration is diagnosable without reading source: `GET /api/doctor` reports
every variable this code reads, whether it is present and well-formed, what breaks
without it, and how to fix it. It cannot test a credential's *validity* without
calling out, so it reports presence and shape only — a wrong client secret fails at
the provider, and the guide says so.
[`docs/SIGN-IN-AND-ENV.md`](docs/SIGN-IN-AND-ENV.md) covers the provider setup steps
and what the Vercel "Needs Attention" badge does and does not mean.

## Limits this prototype is honest about

- No government registry or issuer API integration. Anything that would require
  one is labelled **needs issuer check**.
- No biometric matching, and no liveness detection.
- No email delivery: an invited teammate is a recorded intent. That also means
  there is no password reset over email and no verified-email gate on a work email
  address — the sign-up form is a workspace claim, not a proof.
- Apple's client secret is a JWT that expires in about six months; when it does,
  Apple sign-in stops while every other provider keeps working.
- Account linking accepts only the six providers on the trusted list, and only when
  the provider reports the email as verified: the same address at an untrusted
  provider creates a separate account rather than attaching to yours.
- A configured deployment whose database is unreachable returns `503
  DATABASE_UNREACHABLE` instead of a login. It cannot work without the database;
  the point is that it names the fault instead of returning a blank page.
- No card processor: a plan change provisions limits, it does not charge.
- Demo state is per process; multi-instance deployments need Postgres.
- Output is decision support. It is never a legal identity determination, and a
  human remains accountable for every action.
- File forensics prove what happened *to a file*. A skilled physical forgery
  photographed cleanly is outside what any byte-level check can establish, and
  the UI says so next to the verdict.
- Known follow-up: the ZIP half of the polyglot probe matches the literal `PK`
  pair anywhere in a file, so prose containing "PK" can raise it. It never fails a
  document on its own (no severity), but it should be anchored to a chunk boundary.
