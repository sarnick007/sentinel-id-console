# Demo script — 3 minutes, 5 minutes, and the Q&A

Written to be shot in one take on a laptop, then played to a **government official**
or an **MNC investment committee**. Every claim in the narration maps to something
visible on screen; nothing is asserted that the product cannot show.

Two rules for the recording:

1. **Never say "AI".** Say "the assist model". The product's authority comes from the
   file forensics, not from a chatbot.
2. **Show a refusal.** The moment a screen says *do not accept*, the pitch is won.
   Demos that only show success are demos of a toy.

---

## Before you record (2 minutes, once)

```bash
npm run build && npm start -- --port 3400
```

| Check | Expected |
| --- | --- |
| `http://localhost:3400` | Landing page, no console errors |
| Console chip in header | `Offline engine` or `Assist model live` (either is fine to narrate) |
| `/check` | Public checker renders with the Hindi labels |
| Screen one forged file | Use `scripts/fixtures/` (see below) so the result is reproducible |

Browser setup for a clean recording:

- Window **1440 × 900**, browser zoom **100%**, bookmarks bar hidden, one tab.
- Dark theme (the default). Light theme photographs badly on compressed video.
- Reduced motion **off** so the reveal animations play, but do not scroll during a
  transition — let each section settle for ~300 ms before the next scroll.
- Disable notifications. Nothing kills a demo video faster than a chat popup.

Generate the fixture files once (forged and clean, both tiny):

```bash
node scripts/fixtures.mjs
```

That writes `clean-photo.jpg`, `forged-exif.jpg`, `template-flat.jpg`,
`edited-certificate.pdf` and `clean-certificate.pdf` into `scripts/fixtures/`.
The folder is git-ignored and every file is synthesised — no real identity
document is ever used.

---

## The 3-minute cut (for a walkthrough call)

### 0:00 — The sentence (landing page)

> "Every institution in this country makes high-stakes decisions on messy inputs: a
> photo of an ID, a forwarded PDF, a voice note. Today that is a person, a hunch and
> no record. SENTINEL-ID turns that into an evidence file."

Scroll **once**, slowly, to the citizen band. Stop.

> "And it is free for a citizen to use. No account."

### 0:25 — The citizen check (`/check`)

Navigate to `/check`. Choose **Aadhaar**. Upload `forged-exif.jpg` from the fixtures.

> "A normal person. No training. They upload a photo."

Wait for the staged progress (Uploading → Reading → Checking).

> "We are not reading the pixels and guessing. We are reading the file itself."

Result lands: **Do not accept / Needs a human check**.

Point at the reasons list, then open **Expert** on the detail strip.

> "The file names the software that last saved it. A camera does not do that. The
> Aadhaar number's structure is impossible. And this exact file has been submitted
> before."

### 1:10 — The officer console (`/console`)

Demo entry → **Screen document** → sample capture → **Run screening**.

> "Same engine, with the officer's workflow on top: verdict, evidence score, the
> forgery panel, and the reason for every check."

Point at the **File forensics · model-independent** panel, then the layman strip.

### 1:45 — The audit trail

Sidebar → **Audit trail**.

> "Every decision is a hash-chained event. Edit a row and the chain breaks — here is
> the integrity check, live."

### 2:05 — Billing & usage

> "This is the commercial spine. The counters you see are the counters the API
> enforces — before any model spend."

Click **Billing & usage**. Then **Team & API** → create a key.

### 2:25 — The API

Terminal, one command:

```bash
curl -s -X POST http://localhost:3400/api/triage \
  -H "Authorization: Bearer snl_live_…" \
  -F 'message=my father has chest pain and cannot breathe near Howrah station'
```

> "Same engine, machine to machine. `112` and `108`, a dispatch-ready handoff, and a
> verification column that says what was checked and what needs the issuer."

### 2:50 — Close

> "₹499 a month for a desk. Nothing in this product takes a consequential action
> without a person. That is the whole design."

---

## The 5-minute cut (for a committee)

Insert these after 1:45. Everything else stays.

### The forgery technique ladder

Upload the four fixtures in order and name the technique each one trips:

| Fixture | Expected result | What to say |
| --- | --- | --- |
| `clean-photo.jpg` | **No tampering found** in the file | "A photograph of a document. Nothing wrong in the file. We still say: confirm the holder with the issuing office — we check files, not people." |
| `forged-exif.jpg` | **A human should check** · editor signature | "Edited in Photoshop. The file names the software that saved it. A camera does not do that." |
| `edited-certificate.pdf` | **Do not accept** · 3 revisions + active content | "A certificate saved three times after issue, with a script inside. This is not a bad scan, it is an attack." |
| same file again | **Do not accept** · exact duplicate | "And it remembers. Submit it twice, we notice." |

### The honest gap

Open **Settings**.

> "We do not query UIDAI, DigiLocker, VAHAN or the ECI. Every claim that would need
> them is labelled *needs issuer check*. That is not a limitation we are hiding — it
> is the roadmap, and it is the reason a compliance officer will approve this."

### The unit economics

Pricing page.

> "₹499 for 1,500 screenings and 6,000 triages. Under ten paise a case. One bad KYC
> approval costs more than a year of this plan."

---

## Q&A — the six questions you will actually be asked

**1. "So it's a wrapper over a model?"**
No. Turn the model off — the product still works, and the demo above still catches
all four forged files, because file forensics is deterministic code. The model adds
visual judgement on top; it cannot override a checksum or a quantisation table.

**2. "How accurate is the forgery detection?"**
Be precise, not boastful: it detects **file-level tampering** — re-encoding, editor
signatures, post-issue PDF edits, appended payloads, header/content mismatches and
reuse — with deterministic rules and zero false negatives on those categories. It
does **not** detect a skilled physical forgery photographed cleanly. That needs the
issuer, and the product says so on screen. Claiming otherwise would fail the first
security review.

**3. "Which government body has approved this?"**
None yet. This is a working system with a documented control set, not an approved
product. What a department can do tomorrow is a 30-day pilot on one desk, at zero
cost, with no data retained.

**4. "Where does the data go?"**
By default nowhere: processed in memory, discarded with the response, only a hash
kept for duplicate detection within the workspace. The Sovereign tier runs in-region
or on-premise with the model endpoint inside the buyer's boundary, and ships the DPDP
Act 2023 data-flow map.

**5. "What happens when the model is wrong?"**
It cannot raise confidence beyond the evidence ceiling (+12 points), cannot produce a
`GENUINE` verdict alone, and cannot take an action. A wrong model output degrades to
*needs a human check*, which is the correct commercial outcome.

**6. "Why won't a bank just build this?"**
They will build the wrapper in a month and then discover the hard part: the check
library, the fusion policy an auditor will accept, and the tamper-evident ledger.
That is three years of domain work, and it is the entire product.

---

## Failure recovery — if something breaks on camera

| Symptom | Say this | Do this |
| --- | --- | --- |
| Result returns in under 300 ms and says "offline rules" | "The assist model is not configured on this machine — the deterministic engine answered instead, which is the point." | Keep going. This is honest and still impressive. |
| A 402 appears | "That workspace has used its plan allowance. Here is the upgrade path." | Billing → choose Desk. The gate is a feature. |
| A 429 appears | "Rate limit — shared IP." | Wait 60 s, or use a fresh incognito window. |
| OCR not available | "Local OCR is unavailable on this node, so we fall back to the model transcription, which must still pass its checksum." | Continue; the checks are unaffected. |
| Nothing loads | "Let me restart the server." | Restart, then resume from the last section. Never debug live. |

---

## What not to say

- Not "100% accurate". Not "government-approved". Not "detects all forgeries".
- Not "we use AI to detect AI". The forensics are older and stronger than that.
- Not a price you have not shown on the pricing page.
