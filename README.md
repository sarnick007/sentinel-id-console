# SENTINEL-ID

**Turn messy, real-world input into verified action — and show your work.**

SENTINEL-ID is an evidence-first decision-support platform with two workflows on
one engine:

| Workflow | Messy input | Structured, verified output |
| --- | --- | --- |
| **Document forgery analysis** | passport, Aadhaar, PAN, EPIC, licence or certificate; photo, screenshot or PDF | forgery verdict, technique detected, per-check pass/fail with plain-language reasons, next action, document hash |
| **Public checker** (`/check`) | the same, with no account and no model spend | a plain-language answer in Hindi and English, with an explicit "what this cannot tell you" |
| **Intent triage** | voice-note transcript, Hinglish narration, phishing forward, photo, messy medical papers | severity, category, correct service and number, dispatch-ready handoff, verified vs. *needs issuer check* claims |

The design principle behind both: **the assist model reads intent, deterministic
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
   the UI with the reason. No database → signed demo sessions, nothing persisted.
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
| `/sign-up`, `/sign-in` | workspace provisioning (or instant demo workspace) |
| `/console` | screening, triage, case queue, audit trail, **billing & usage**, **team & API**, settings |
| `/api/analyze` | document screening (session or Bearer key) |
| `/api/analyze/layman` | public checker (no account, per-IP rate limit, no model spend) |
| `/api/triage` | intent triage (session, Bearer key, or rate-limited anonymous) |
| `/api/workspace` | workspace snapshot: plan, quotas, usage, members, keys |
| `/api/workspace/plan` · `/members` · `/keys` | plan changes, seats, scoped API keys |
| `/api/health` | honest capability report — never advertises what is not configured |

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

Full setup, deployment, OAuth and troubleshooting: [`docs/NEXT-STEPS.md`](docs/NEXT-STEPS.md).

---

## Verify it

```bash
npm run typecheck && npm run build
npm run test:forensics     # 19 parser assertions, no server needed
npm start -- --port 3400 & # then, in another shell:
npm test                   # 87 end-to-end assertions against the live server
```

CI (`.github/workflows/ci.yml`) runs two jobs with **no external credentials**:

- `verify` — typecheck, build, boot, health, triage, 401 on `/api/cases`, 403 on
  cross-site demo login.
- `demo_workspace` — provision a workspace, issue an API key, triage over Bearer
  auth, 401 on an invalid key, force the free plan and assert the billing gate
  returns **402** (not 500), 403 on a cross-site plan change, and grep every public
  page for vendor or marketing leakage.

---

## Layout

```
app/                   routes (marketing, pricing, auth, console, api/*)
components/            landing-page, triage-console, officer-dashboard,
                       billing-console, site-header/footer, theme
lib/                   plans (catalogue), workspace (metering, keys, gates),
                       workspace-view (read model), ai, fusion, triage,
                       documents, audit, session, http, rate-limit, store
db/migrations/         0001_init.sql (operational schema)
docs/                  PITCH, SECURITY, SAAS, BUSINESS, NEXT-STEPS
```

---

## Limits this prototype is honest about

- No government registry or issuer API integration. Anything that would require
  one is labelled **needs issuer check**.
- No biometric matching, and no liveness detection.
- No email delivery: an invited teammate is a recorded intent.
- No card processor: a plan change provisions limits, it does not charge.
- Demo state is per process; multi-instance deployments need Postgres.
- Output is decision support. It is never a legal identity determination, and a
  human remains accountable for every action.
