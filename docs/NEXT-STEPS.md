# Setup and deployment

Follow these in order. **Only one key is needed for a full demo** — an assist-model
key. Everything else is optional, or only needed once a real customer is live.

> The website deliberately names no model vendor. In code the variable is
> `GOOGLE_GENERATIVE_AI_API_KEY`; in the product it is always "the assist model".

---

## The 60-second version

| What | Why | Cost |
| --- | --- | --- |
| 1. Get an assist-model API key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Without it the app runs in *offline engine* mode (works, but no model review) | Free tier, no card |
| 2. Put it in `.env.local` as `GOOGLE_GENERATIVE_AI_API_KEY` | Turns on visual document review + generative triage | — |
| 3. Deploy to Vercel with that one env var | Gives you a public URL for the pitch | Free |
| 4. Run the 90-second demo script once, end to end | Judges notice when a demo breaks | — |
| 5. Rehearse the 6 judge answers in `docs/PITCH.md` §8 | You will be asked "is this just a wrapper?" | — |

You can pitch **today** with only steps 1–2 done locally, or steps 1–3 for a public link. Steps in later sections (database, accounts, Google OAuth) are for after the hackathon unless you specifically want real logins on stage.

---

## Step 1 — Get the assist-model key (the only required one)

1. Go to **[aistudio.google.com/apikey](https://aistudio.google.com/apikey)** and sign in with the Google account you will present with.
2. Click **Create API key**. If asked, let it create/select a project.
3. **Copy the key now** (starts with `AIza…`). Treat it like a password.
4. If the console shows **"Verification needed"** on the project, click **Verify project** and scan the QR with your phone. Region check: India is supported, and the free tier needs no credit card.

**About model names — read this before you panic at a 404.** Google deprecated `gemini-2.5-flash` for *new* keys in late 2026. This branch's default is already `google/gemini-3.5-flash-lite` with `google/gemini-2.5-flash-lite` as the fallback, and the app tells you exactly what it tried. If a model is unavailable for your key:

```bash
# .env.local — pick a model your key can actually reach
SENTINEL_MODEL=google/gemini-3.5-flash-lite
SENTINEL_FALLBACK_MODEL=google/gemini-2.5-flash-lite
# optional extra attempts, tried in order:
SENTINEL_MODEL_FALLBACKS=google/gemini-3.6-flash,google/gemini-3-flash-preview
```

Check what your deployment is doing at any time:

```bash
curl -s http://localhost:3000/api/health | jq '.ai'
```

```json
{
  "status": "ready",
  "attempts": ["google:google/gemini-…"],   // set SENTINEL_MODEL_VERBOSE=true to see real ids
  "lastFailureReason": null
}
```

**Free-tier reality check.** Free quota is per *project*, not per key, and it is small (historically single-digit requests per minute and low requests per day on Flash models; check [aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit) for yours). It resets at midnight Pacific. For a live pitch: **do not build the demo on the free key.** Either link billing (Tier 1, ~$5 prepay) for the event, or pre-warm nothing and keep the demo to ~10 model calls. The app degrades honestly if you hit the cap: you get the offline plan plus a banner saying why.

---

## Step 2 — Run it locally with the model on

```bash
cd sentinel-id-console
npm install
cp .env.example .env.local
```

Edit `.env.local` and set only this line (leave the rest commented):

```bash
GOOGLE_GENERATIVE_AI_API_KEY=AIza...your key...
```

```bash
npm run dev
```

Open <http://localhost:3000>. Confirm the console header chip reads **Assist model live** (not *Offline engine*), and `/api/health` shows `"status": "ready"`.

If it still says offline: check the terminal for `[ai] attempt failed … [auth|quota|model-unavailable|network]` — that tag is the fix, not a mystery.

> Heads-up: if you run inside a sandboxed/CI environment with no outbound internet, model calls fail with a `network` signal and the app correctly falls back to the offline engine. That is expected outside a normal machine or Vercel.

---

## Step 3 — Deploy to a public URL (Vercel)

1. Push the branch (already done) and open the PR #38 → merge it to `main`, **or** deploy the branch directly for a preview.
2. In Vercel: **Add New → Project → import `sarnick007/sentinel-id-console`.**
3. Framework preset: **Next.js** (auto-detected). Build `npm run build`, install `npm install`.
4. **Environment Variables → add exactly one for the pitch:**

   | Key | Value | Environments |
   | --- | --- | --- |
   | `GOOGLE_GENERATIVE_AI_API_KEY` | your `AIza…` key | Production, Preview, Development |

   Leave `DATABASE_URL` and `SENTINEL_SESSION_SECRET` **unset** — that is demo mode, which is what you want: nothing persisted, demo login works out of the box.
5. Deploy. Then verify:
   - `https://your-app.vercel.app/api/health` → `mode: "demo"`, `ai.status: "ready"`.
   - Landing page → *Try live triage* → run the **Medical · voice note** sample.
   - *Open the officer console* → **Use a sample capture** → *Specimen passport* → **Run screening** → confirm the model findings are non-empty (proves the model ran).

**If you add a database later**, Vercel sets `VERCEL_URL` automatically but you must set `SENTINEL_SESSION_SECRET` (`openssl rand -hex 32`) and `DATABASE_URL`, plus `SENTINEL_PUBLIC_URL=https://your-domain` — see Step 5.

---

## Step 4 — Rehearse the pitch (do not skip this)

Run this exact sequence twice, once on localhost and once on the deployed URL.

1. Landing → **Medical · voice note** → *Turn this into an action plan*.
   - Expected: `CRITICAL · medical`, detected language *Hinglish (romanised Hindi)*, routing **112** / **108**, a first-aid step that defers to a clinician, and the location marked **unverified**.
2. **Phishing SMS** sample → category `fraud`, routing **1930**.
3. *Open the officer console* → **Use a sample capture** → *Specimen passport* → **Run screening**.
   - Expected with the model live: MRZ check digits **pass**, MRZ↔printed-expiry **pass**, model findings populated, verdict `MANUAL_REVIEW`, confidence capped well below 100.
4. **Audit trail** → chain-integrity banner reads *Chain intact*.
5. **Settings** → deployment posture says *Assist model live* and *in-memory demo store*.

Failure modes you should be able to explain out loud:

| If this happens | What it means | What to say |
| --- | --- | --- |
| Banner: *The assist model did not answer: …quota exhausted* | Free tier cap | "It degrades to the deterministic engine by design — that's the safety property." |
| Verdict is `MANUAL_REVIEW` with high confidence | Correct behaviour: no issuer API exists | "It refuses to call anything genuine without issuer verification." |
| *engine offline* on the OCR check | `tesseract.js` couldn't fetch language data | "OCR is on-node; if its data isn't provisioned we say so instead of guessing." |

---

## Step 5 — Real accounts + database (after the hackathon)

Only needed for persistent cases, real officer logins, and Google OAuth.

1. **Postgres** — create a database (Neon, Supabase, or RDS). Copy the connection string; keep `?sslmode=require`.
2. **Generate a secret:**
   ```bash
   openssl rand -hex 32
   ```
3. **Apply the schema** (creates auth tables, `document_job`, `audit_event`, and the append-only audit trigger):
   ```bash
   psql "$DATABASE_URL" -f db/migrations/0001_init.sql
   ```
4. **Set env:**
   ```bash
   DATABASE_URL=postgresql://...
   SENTINEL_SESSION_SECRET=<the openssl value>
   SENTINEL_PUBLIC_URL=https://your-domain
   ```
   Remove `SENTINEL_DEMO_MODE` (or set it to `false`). In production the app **refuses to boot** without the secret — that is intentional.
5. **Verify:** `/api/health` → `mode: "operational"`, `capabilities.accounts.ok: true`. Sign up with email + password (min 10 chars) and confirm the case queue persists across restarts.

### Google OAuth (optional, only if you want "Continue with Google")

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → **Create credentials → OAuth client ID → Web application.**
2. **Authorised JavaScript origins:**
   - `http://localhost:3000`
   - `https://your-app.vercel.app`
3. **Authorised redirect URI** — the exact path Better Auth uses is `/api/auth/callback/google`:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://your-app.vercel.app/api/auth/callback/google`
4. Copy the client ID/secret into env:
   ```bash
   GOOGLE_CLIENT_ID=...apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=...
   ```
5. Configure the OAuth consent screen (External, Testing) and add your own Google account as a test user — otherwise Google blocks the login.
6. Redeploy. `INVALID_ORIGIN` in the UI means the preview host isn't trusted: set `SENTINEL_PUBLIC_URL` to the exact origin you're using.

> The Google Drive import (`/api/drive`) additionally needs the Vercel Connect connector `google/officer-google-drive`. It is **not** required for the pitch — the demo already shows Drive-less screening, and Drive import is disabled for demo sessions by design.

---

## Step 6 — Optional hardening before anything public

| Item | Action |
| --- | --- |
| Rate limits are per-instance | For multi-instance production, move `lib/rate-limit.ts` to Upstash/Redis |
| Demo login on a public URL | Set `SENTINEL_DEMO_LOGIN=false` once you don't want anonymous console access |
| Anonymous triage | Set `SENTINEL_PUBLIC_DEMO=false` to require sign-in |
| Embedding | `SENTINEL_FRAME_ANCESTORS='self'` in production so nobody iframes your console |
| OCR in a locked-down network | Set `SENTINEL_TESSERACT_LANG_PATH=/opt/sentinel/tessdata` and ship the language files |
| Independence | Get an external security review before real identity documents — `docs/SECURITY.md` lists the residual risks honestly |

---

## Troubleshooting table

| Symptom | Cause | Fix |
| --- | --- | --- |
| Chip says *Offline engine* although the key is set | Env not loaded / wrong name | It must be `GOOGLE_GENERATIVE_AI_API_KEY` (or `GEMINI_API_KEY`); restart `npm run dev` after editing `.env.local` |
| `[ai] … [auth]` | Invalid or revoked key | Regenerate at aistudio.google.com/apikey |
| `[ai] … [model-unavailable]` | Model retired for your key | Set `SENTINEL_MODEL` to a model listed on your AI Studio page |
| `[ai] … [quota]` | Free-tier RPM/RPD hit | Wait for reset (midnight Pacific), or link billing |
| `[ai] … [network]` | Deployment has no egress to `generativelanguage.googleapis.com` | Allow the host / use Vercel, or accept offline mode |
| `/api/health` shows `sessionSecretEphemeral: true` | No `SENTINEL_SESSION_SECRET` | Fine in demo; required in production |
| `503 AUTH_NOT_CONFIGURED` on sign-in | No database | Use the guided demo, or complete Step 5 |
| Screening result has zero model findings | Model unavailable, or verdict came from the type gate | Check `/api/health` `ai.lastFailureReason` |
| Audit chain shows "broken" | An entry was edited/removed | Expected — that's the tamper detection working; restart clears demo state |

---

## What I would do in your position, in order

1. **Right now:** key → `.env.local` → `npm run dev` → confirm *Assist model live* → run the three demo scenarios. (20 minutes)
2. **Tonight:** deploy to Vercel with that single env var, run the demo on the deployed URL for a friend, fix anything that surprises you. (30 minutes)
3. **Before the pitch:** rehearse `docs/PITCH.md` §4 and §8 out loud, and decide which two scenarios you'll show — you will not have time for more than two.
4. **After the hackathon:** Step 5 (database + accounts), then start the issuer-integration conversation; that is the only thing standing between this and a real pilot.

One thing I'd flag honestly: the weakest point in a live demo is the free-tier quota, not the code. If the venue Wi-Fi or the quota fails, the app will look like it's "not using AI" — so either link billing for the event or lean into the offline engine as a *feature* and say it out loud before the judge asks.

---

## Step 6 — Running this as a business, not a demo

The product now ships the commercial layer in the same repo. Nothing extra to
install; it works in demo mode out of the box.

| Surface | Where | What to check |
| --- | --- | --- |
| Pricing page | `/pricing` | Plans, annual saving, comparison table, procurement FAQ |
| Sign-up | `/sign-up` | Pilots start on the free **Pilot** plan (`100 / 300 / 1,000`) |
| Billing & usage | console → **Billing & usage** | Live meters, 7-day volume, plan change, billing contact |
| Team & API | console → **Team & API** | Seats enforced by plan, invite/remove, scoped API keys |
| Developer API | `/api/triage`, `/api/analyze` | `Authorization: Bearer snl_live_…`, `402` when the allowance is spent |

What is real: plan limits are declared once in `lib/plans.ts` and enforced in the
request path **before** any OCR or model spend; usage is metered per workspace and
per UTC month; API keys are stored as SHA-256 hashes, scoped, revocable and shown
exactly once; every commercial mutation lands in the audit ledger.

What is deliberately not real: **no card processor**. A plan change provisions
the limits and returns `billing.status: "pending-payment"`. `docs/SAAS.md` §4
lists exactly what the provider integration must add (checkout session, signed
webhook, idempotent replay, dunning). Say this plainly rather than implying a
working checkout.

Demo workspaces start with sample usage so the billing screens are populated —
they are labelled `sample` in the UI and the API. A real account (database
configured) starts at zero on the Pilot plan.

For the commercial narrative — wedge, moats, unit economics, land-and-expand,
risks — read [`docs/BUSINESS.md`](docs/BUSINESS.md). For the five-minute
commercial demo order, see §10 there.


---

## Step 7 — Verify it before the recording

Two commands, no external services required:

```bash
npm run test:forensics   # 19 forensic-parser assertions, runs in ~2s
npm start -- --port 3400 & node scripts/edge-cases.mjs   # 87 end-to-end assertions
```

Generate the files used in the demo script:

```bash
node scripts/fixtures.mjs   # scripts/fixtures/ — synthetic, git-ignored
```

Read [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md) before you record. It has the
3-minute and 5-minute cuts, the four fixtures in the order that tells the story, the
six questions a government official or a VC will ask, and the failure-recovery table
for when something breaks on camera.

### India-specific deployment notes

- **Pricing** is in rupees and excludes 18% GST. A GSTIN invoice is issued on
  request; a government department can be billed against a purchase order rather
  than a card.
- **Region.** Put the deployment in Mumbai or Chennai (`bom1` / `maa1`) if you are
  demonstrating to a department. Latency to a reviewer matters more than to a
  benchmark.
- **The public checker never calls a model.** That is intentional: a free national
  service cannot carry a per-request inference bill, and it removes the
  denial-of-wallet risk of an unauthenticated endpoint.
- **DPDP Act 2023.** The Sovereign tier ships a data-flow map. For a demo, the
  honest sentence is: "demo mode retains nothing; a production deployment requires
  the buyer's retention policy before real documents are processed."
