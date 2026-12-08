# SENTINEL-ID — the business case

A one-page commercial narrative for a procurement conversation, an investor
screen or a founder-led sales call. Technical claims are all traceable to
`docs/SECURITY.md`, `docs/SAAS.md` and the code itself.

---

## 1. The one-liner

> **SENTINEL-ID turns messy, real-world input into verified action — and shows
> its work, so a human can put their name on the decision.**

Two workflows, one evidence engine:

| Workflow | Buyer | Input | Output |
| --- | --- | --- | --- |
| **Document screening** | KYC / onboarding, branch ops | passport, Aadhaar, PAN, EPIC, licence photo | verdict, evidence score, tamper signals, per-check reasoning, next action |
| **Intent triage** | emergency intake, municipal control rooms, fraud ops | voice-note transcript, photo, SMS forward, messy papers | severity, category, correct service + number, dispatch-ready handoff, verified vs. needs-issuer-check claims |

---

## 2. Why now

1. **Frontier models are finally good enough to read messy Indian input** —
   Hinglish narration, low-light phone photos, mixed-script documents.
2. **Nobody is allowed to deploy them raw.** Model output cannot be the basis of
   a KYC rejection or a dispatch decision. The blocker is not capability, it is
   *defensibility*.
3. **The defensibility layer is the product.** Deterministic checks, confidence
   caps, hash-chained audit and a human-decision invariant are not compliance
   features bolted on later — they are the reason a bank can say yes.

---

## 3. The wedge

Start with a workflow that has **high volume, high consequence and an existing
human reviewer**:

- A KYC desk already rejects documents. It needs to reject them consistently and
  explain why.
- A hospital intake desk already triages. It needs the narration turned into a
  structured note without losing the patient's own words.
- A fraud ops team already reads reports. It needs the same report classified the
  same way twice.

In each case the buyer is not shopping for "AI". They are shopping for **fewer
reviews, faster, with a defensible record**. That is a budget line, not an
experiment.

---

## 4. What makes it hard to copy

| Moat | Why it compounds |
| --- | --- |
| **Deterministic check library** | ICAO 9303 MRZ, Aadhaar Verhoeff, PAN/EPIC structure, chronology, coordinate bounds — each one is domain work a generic wrapper will not do |
| **Fusion model with a hard cap** | The policy that a model may add at most 12 points of confidence is a product decision encoded in code; competitors who trust the model cannot match it without redesigning |
| **Audit ledger as a feature** | Hash-chained events, exportable and re-verifiable, are what an auditor buys |
| **Honest degradation** | The product names the reason it fell back instead of inventing an answer — this is what survives a security review |
| **Same engine behind UI and API** | An integration prototype becomes production without a rewrite |

---

## 5. Unit economics (current build)

| Plan | Price (₹, excl. GST) | Included | Gross margin driver |
| --- | --- | --- | --- |
| Pilot | free 30 days | 100 screenings, 300 triages, 1,000 API calls | near-zero: the forensic and deterministic engines answer with no model call at all |
| Desk | ₹499 / mo | 1,500 screenings, 6,000 triages, 25,000 API calls, 5 seats | ~₹0.07 per case at full volume; file forensics is pure CPU |
| Institution | ₹2,499 / mo | 12,000 / 40,000 / 2,00,000, 25 seats, SSO | priced below the cost of one avoided bad approval |
| Sovereign | from ₹1,49,000 / yr | negotiated volume, in-India or on-premise | priced on deployment and support, not tokens |

The public checker (`/check`) is deliberately **model-free**: it is free to the
citizen and costs the operator nothing per use, which is what makes a nationwide
free tier commercially survivable.

The important property: **the free tier costs almost nothing to serve.** With no
assist-model credential the product still answers, so a trial can run for weeks
without a metered spend.

---

## 6. Land and expand

1. **Land** — one desk, one workflow, thirty-day pilot, no card.
2. **Expand within the desk** — more seats, more volume, retention beyond 90 days.
3. **Expand across the institution** — SSO, role separation, signed audit export,
   in-region model endpoint.
4. **Expand into the workflow itself** — the API lets the queue, CRM or dispatch
   system call the engine, which is where usage becomes structural.

Each step is a plan boundary that already exists in `lib/plans.ts`, so the sales
conversation and the product configuration are the same object.

---

## 7. Positioning against alternatives

| Alternative | What it does | Why this wins |
| --- | --- | --- |
| Generic LLM chat | answers the question | no evidence layer, no audit, no verdict discipline — unusable in a regulated process |
| ID-verification vendor | registry and biometric checks | requires issuer integrations and enrols the customer in a long procurement; no messy-input triage |
| OCR / data-extraction API | extracts fields | no judgement, no routing, no human-in-the-loop record |
| In-house prompt + spreadsheet | cheap to start | cannot show why a decision was made, drifts silently, no audit trail |

SENTINEL-ID is the layer that sits **between** extraction and the registry: it
decides what can be claimed now, what must be escalated, and records both.

---

## 8. Risks, stated plainly

1. **Issuer integrations are the long pole.** Until UIDAI/DigiLocker/VAHAN/ECI
   lookups exist, the product says "needs issuer check" — which is honest but
   limits the strength of a "genuine" verdict. Roadmap, not a secret.
2. **Model-provider dependency.** Mitigated by vendor-neutral configuration, a
   fallback chain, a deterministic engine and a documented self-hosted path.
3. **Accuracy claims must stay modest.** The product outputs an evidence score,
   never a probability of authenticity, and never a legal determination.
4. **Procurement is slow.** The self-serve Pilot plan exists to shorten the
   evaluation, not to replace the security review.
5. **Liability framing.** Decision support only, human accountable, no
   enforcement action taken by the software — stated in the Terms, the UI and the
   API responses.

---

## 9. What the next ninety days look like

| Window | Focus | Proof point |
| --- | --- | --- |
| Weeks 1–2 | One pilot desk live, 200 real anonymised cases | reviewer time per case before/after |
| Weeks 3–6 | Postgres persistence + billing provider + SSO scaffold | a paid workspace that invoices correctly |
| Weeks 7–10 | Issuer integration #1 (DigiLocker or VAHAN sandbox) | a claim that moves from *needs issuer check* to *verified* |
| Weeks 11–13 | Security pack + audit export for a regulated buyer | a completed vendor questionnaire |

---

## 10. How to demo it commercially (5 minutes)

1. **Open the landing page.** Say the one-liner. Do not open a slide.
2. **Triage a real messy sentence** (the Hinglish medical sample). Point at the
   verification column: one claim verified, one explicitly pending an issuer.
3. **Screen the specimen passport.** Show the MRZ check digits and the confidence
   cap footnote — the model is not allowed to overrule the code.
4. **Open the audit trail.** Show the chain-integrity banner, then change a case
   status and show the new event appear.
5. **Open Billing & usage.** Show the meters, then say: *"this is the same number
   the API enforces — here is the 402."* Issue a key and call the API in a terminal.
6. **Close on the constraint, not the feature:** *"nothing in this product takes a
   consequential action without a person."*
