# SENTINEL-ID — PromptWars pitch pack

> **Prompt:** *Build a Gemini-powered app that solves for societal benefit, acting as a universal bridge between human intent and complex systems — converting unstructured, messy real-world inputs into structured, verified, life-saving actions.*

---

## 1. The one-liner

**SENTINEL-ID turns anything a person can capture — a panicked voice note in Hinglish, a photo of a flooded lane, a phishing SMS, a stack of contradictory discharge papers, a passport photo — into a structured, verified, life-saving action, with a deterministic evidence layer the model is not allowed to override.**

Not "an LLM answered". A defensible decision, with the evidence attached and a human accountable.

---

## 2. Why the brief is hard (and what everyone else will build)

The brief has three traps, and each maps to a real failure mode:

| Trap in the brief | What a naive build does | What SENTINEL-ID does |
| --- | --- | --- |
| *"Unstructured, messy, real-world inputs"* | One textarea, English only, expects clean typing | Accepts photo + text; handles Hindi, Bengali, Hinglish and English; publishes a sample library including a conflicting medical record |
| *"Structured"* | Returns prose, so the "structure" is vibes | Returns a zod-validated object: category, severity, facts with provenance, entities, actions with owner/urgency/channel/script, verification status, missing information, red flags, dispatch handoff |
| *"Verified"* | Slaps a confidence number on a guess | Runs checks in code that a model cannot fake, caps the model's score against them, and labels every claim *verified-deterministically / needs-issuer-check / conflicting / unverified* |

That last row is the whole pitch. **Verification is an architecture, not an adjective.**

---

## 3. Two bridges, one engine (societal benefit, twice)

**Bridge A — Intent → action (citizen-facing).**
A person under stress does not fill forms. They voice-note. SENTINEL-ID classifies severity, pulls out the facts that responders need, tells them *which* number to call, drafts the sentence to say, and produces a handoff a control room can act on — while stating plainly what is still unverified.

**Bridge B — Document → decision (officer-facing).**
A checkpoint officer gets a verdict with the *reason*, the deterministic checks behind it, the tamper signals against it, and a hash-chained audit event. A model that hallucinates a passport number fails the MRZ check digit — which is the desired behaviour, not a bug.

Both share: Gemini extraction → deterministic verification → fusion with a hard confidence cap → human decision → append-only audit.

---

## 4. The 90-second live demo

1. **Landing** → click `Medical · voice note` → **Turn this into an action plan**.
   Point at: `CRITICAL · medical`, `Hinglish (romanised Hindi)`, routing to **112/108**, the first-aid step that says *let a clinician assess*, and the verification table that marks the location **unverified** because no geocoder was called.
2. Click `Phishing SMS` → routing flips to **1930**, category `fraud`, and the PIN/mobile checks appear as *verified-deterministically* while the "you lost money" claim stays *unverified*.
3. **Open the officer console** → **Use a sample capture** → `Specimen passport` → **Run screening**.
   Point at: MRZ check digits **pass**, MRZ-vs-printed-expiry **pass**, confidence capped below the deterministic score, verdict forced to `MANUAL_REVIEW` because no issuer check exists, and the file fingerprint.
4. **Audit trail** → the chain-integrity banner. Every action above is hash-chained; editing a record breaks verification visibly.
5. **Settings** → the deployment-posture page. It says *Offline engine* when no key is present. Nothing is claimed that isn't real.

If the venue Wi-Fi dies: everything in that list still works, because the offline engine and the UI never depend on the model.

---

## 5. Architecture (say this in one breath)

> Deterministic checks first, Gemini second, fusion enforces the ceiling, human decides, audit remembers.

```
input ─┬─ text ────────────┐
       ├─ image ──► preflight (magic bytes, dims, PDF trailer)
       └─ documents ──► OCR (on-node, time-boxed) ──► QR decode (bounded)
                                   │
                     deterministic verification (code, not prompt)
                     · ICAO 9303 MRZ check digits + composite
                     · Aadhaar Verhoeff checksum
                     · PAN / EPIC structure, date plausibility
                     · MRZ ↔ printed-date reconciliation
                     · PIN shape, coordinate bounds, number formats
                                   │
                       Gemini 2.5 Flash (structured output, temp 0)
                                   │
                        fusion: blockers, weighting, ±12-pt cap
                                   │
              verdict + evidence + explicit "needs issuer check"
                                   │
                   human decision ──► hash-chained audit
```

---

## 6. Why a judge should believe "verified"

1. **Seven checks run in code, not in a prompt**: MRZ check digits (incl. composite), MRZ↔VIZ dates, Aadhaar Verhoeff, PAN shape, EPIC shape, file magic bytes, date plausibility. You can read them in `lib/documents.ts`.
2. **The confidence cap is explicit**: `min(blend, deterministicScore + 12)`. A confident model cannot outrun weak evidence.
3. **Missing identifier evidence forces manual review** — a well-lit photo of a genuine-looking card is never called "genuine".
4. **The model's own transcription is untrusted**: when OCR is unavailable, Gemini transcribes, and the checksums decide. A hallucinated digit fails.
5. **Claims are typed**: every verification row carries `verified-deterministically`, `needs-issuer-check`, `conflicting` or `unverified`. No silent certainty.
6. **Honest degradation is visible**: no key → *Offline engine* chip; no DB → demo sessions; OCR unavailable → stated on the result card (and shown as an *engine offline* warning rather than evidence against the document).
7. **The gate itself is published**: `docs/SECURITY.md` contains the fusion test matrix — strong evidence + honest model → `GENUINE 87`; model overclaiming on weak evidence → `MANUAL_REVIEW 30`; one tamper indicator → `MANUAL_REVIEW`; two independent indicators → `LIKELY_FAKE`.

---

## 7. Societal impact, concretely

- **Emergency response**: a caller who cannot explain their location coherently still produces a usable dispatch note; the app is language- and literacy-tolerant.
- **Cyber-fraud**: phishing SMS becomes a 1930 report with the suspicious domain extracted and the "I clicked" admission preserved, instead of a panicked search.
- **Identity fraud at scale**: screening that shows its reasoning reduces both false acceptances and wrongful rejections, and produces an audit trail a supervisor can review.
- **Medical history chaos**: conflicting creatinine values across two hospitals are surfaced as a conflict for a clinician, never silently averaged.

---

## 8. Questions judges ask, short answers

**"Is this just a wrapper?"** No. The verification engine is deterministic TypeScript with unit-verifiable algorithms (ICAO 9303 weights 7-3-1, Verhoeff tables). Gemini handles language, extraction and visual review — the parts that genuinely need a model.

**"What if Gemini hallucinates?"** It cannot change a verdict alone: the confidence cap, the missing-identifier gate and the checksum tests all fail closed.

**"What about prompt injection from an uploaded document?"** Inputs are labelled untrusted data in the system prompt, rendered as inert text, and never able to trigger an action. The app cannot dial, dispatch or file anything.

**"Privacy?"** Demo mode retains nothing; fingerprints are SHA-256, never bytes. Operational mode ships with an append-only audit table and a retention policy hook.

**"Why trust your security?"** Because it was audited and fixed in the open: see `docs/SECURITY.md` for the eleven classes of issue found in the original build and what replaced them.

**"What's next?"** Issuer APIs (UIDAI/DigiLocker eKYC, MEA, VAHAN/Sarathi, ECI), sovereign on-prem inference for air-gapped checkpoints, reviewer SLAs with outcome feedback into calibration.

---

## 9. Repo map for reviewers

| Look here | To see |
| --- | --- |
| `lib/documents.ts` | preflight, OCR, MRZ/Verhoeff/PAN logic, date reconciliation |
| `lib/fusion.ts` | the confidence cap and verdict gate |
| `lib/triage.ts` | plan schema, offline engine, deterministic verification merge |
| `lib/ai.ts` | Gemini provider selection + model fallback |
| `app/api/analyze/route.ts` | the full screening pipeline |
| `app/api/triage/route.ts` | the bridge endpoint |
| `lib/audit.ts` | hash-chained ledger + verification |
| `docs/SECURITY.md` | the audit: what was broken, what replaced it |

---

## 11. The commercial pitch (post-hackathon version)

If the room is not a judging panel but a buyer, an investor or a design partner,
the same product is pitched differently. Nothing in the demo changes — the framing
does.

### The sentence to open with

> "We sell the layer that makes an AI decision **defensible**. The customer already
> has a person making this call by hand; we make that person faster, consistent,
> and able to show their reasoning."

### What is being sold, in buyer language

| Buyer pain | What they buy | What they see in the product |
| --- | --- | --- |
| "Our KYC reviewers reject documents inconsistently and cannot explain why" | A per-check evidence record with a confidence cap | Screening console: MRZ/Verhoeff checks, tamper signals, "needs issuer check" labels |
| "Our intake desk re-interviews every caller because the note is unusable" | Structure extracted from messy narration, with provenance per field | Triage console: facts with source, actions with owner + urgency + script, dispatch handoff |
| "Our auditors ask who approved what, and we cannot answer" | A hash-chained ledger with live integrity verification | Audit trail with chain status, export, per-event hash |
| "Our vendor wants us to trust a black box" | The opposite: code that overrules the model | Settings: what is fixed by design, what is not configured |
| "Engineering says integration is a six-month project" | The same engine as an API, metered and scoped | Billing & usage → API keys → `curl` `/api/triage` |

### The five commercial objections and the answers

1. **"Is this just a wrapper?"** No — the wrapper is 15% of the code. The value is
   the deterministic check library, the fusion policy (a model may add at most 12
   points), and the audit chain. Turn the model off and the product still answers;
   that is the test.
2. **"What happens when the model is wrong?"** It cannot produce a `GENUINE`
   verdict on its own, cannot raise confidence past the evidence, and cannot take
   an action. Wrong looks like `MANUAL_REVIEW`, which is the correct commercial
   outcome for a buyer.
3. **"Why not build it in-house?"** They will try, and they will rebuild the same
   three things badly: MRZ/checksum validation, a fusion policy that survives an
   auditor, and a tamper-evident ledger. That is the product.
4. **"What does it cost us at scale?"** The plan table is public and enforced in
   the API. Limits are visible before they are hit, and the 402 names the limit.
   No surprise overage invoice.
5. **"Can we deploy it inside our boundary?"** Enterprise: in-region or on-premise
   model endpoint, SSO, signed audit export, contractual residency. Say "yes, as
   an engagement" — not "yes, click here".

### Pricing logic in one line

Free to prove it (Pilot), $790 to run a desk (Standard), from $3,200 to pass a
security review and deploy in-region (Enterprise). The free tier costs almost
nothing to serve because the deterministic engine answers without a model key.

### The demo order that sells it (5 minutes)

Landing page → triage one messy Hinglish sentence → point at the verification
column → screen the specimen passport → show the confidence-cap footnote → audit
trail chain status → Billing & usage meters → issue a key → call the API in a
terminal → **close on**: *"nothing here takes a consequential action without a
person."*

### What not to claim

- Not a government registry lookup, not a biometric match, not a legal
  determination.
- Not a finished payments stack: plan changes provision limits and return
  `pending-payment`; a provider webhook is the next engineering step
  (`docs/SAAS.md` §4).
- Not "trained on your data". Inputs are processed to produce a response and are
  not retained on the free plan.
