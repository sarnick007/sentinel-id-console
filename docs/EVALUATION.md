# How this project is built, and how to verify each claim

Written for a reviewer who has 15 minutes and will not read 20,000 lines of code.
Every claim below points at the file that backs it and the command that proves it.

```bash
npm ci
npm run typecheck      # strict, no errors
npm run test:unit      # 123 assertions, ~3s, no server, no credentials
npm run build          # production build
npm start &            # then:
npm run test:e2e       # 116 assertions against the live server
```

Nothing above needs an API key, a database, or a network egress to a model.

---

## 1. Problem statement alignment

The product turns a messy real-world input into a structured, explicit decision
that a human can defend. The mapping from input → reasoning → outcome is visible
in the product, not just in the docs.

| What the reviewer needs to see | Where it is |
| --- | --- |
| **One-click sample cases** with a declared expected outcome | `GET /api/analyze/sample`; strip on `/check` — *Genuine capture → clean*, *Edited photo → review*, *Rewritten PDF → forgery* |
| The samples land on the promised outcome | `scripts/edge-cases.mjs` → "sample lands on its declared outcome" (asserted for all three) |
| **Structured reasoning breakdown** in the UI | `components/reasoning-panel.tsx`: ① the file's own evidence, ② what the model said (or that it did not run), ③ the fusion rule and the **confidence ceiling**, and who set it |
| The ceiling is real, not decorative | `lib/fusion.ts`; `tests/fusion.test.ts` proves a model claiming 99% GENUINE cannot escape a strong forensic band |
| A plain-language answer for a non-expert | `/check` outcome card + bilingual labels (`lib/tiers.ts`) |
| Any claim the product cannot make is stated | "what this cannot tell you" on every result, `humanDecisionRequired: true` in every response |

---

## 2. Google services

Three integrations, all optional, all reported by `GET /api/capabilities` and
`/api/health`. The rule is: an integration that did not run is *named* as not
having run, in the API and in the UI.

| Service | Where | Proves |
| --- | --- | --- |
| **Gemini** (assist model) | `lib/ai.ts`, schema in `app/api/analyze/route.ts` | Structured output via a Zod schema, model fallback chain, failure classification (auth/quota/model/region/network/timeout), latency reported per request |
| **Cloud Vision** | `lib/services/vision.ts` | `DOCUMENT_TEXT_DETECTION` in parallel with on-node OCR, Indian-language hints, better read wins, 12 tests covering every failure path |
| **Google OAuth** | `lib/oauth.ts`, `lib/auth.ts`, `components/provider-buttons.tsx` | "Continue with Google" alongside eight other providers, each inline SVG mark (no third-party script, CSP unchanged), enabled only when its credentials exist; session verified server-side on every route. A provider with a verified email links to the same workspace on a second sign-in |

Run the integration without credentials and the same commands still pass — that is
the design constraint, not a fallback.

---

## 3. Security

| Control | Evidence |
| --- | --- |
| No secret in the repo | `.env` and `.env.*` ignored except `.env.example`; `.env.example` documents every variable with no values |
| Upload validation | Magic-byte sniff against a declared-MIME allowlist (`sniffFileType`), 10 MB cap, 415 on mismatch, 413 on oversize — `tests/validation.test.ts` covers a renamed script, GIF, SVG, ZIP and empty body |
| Auth on every non-public route | `getSession()` / `authenticateBearer()`; `tests/edge-cases.mjs` asserts 401 on `/api/cases` and `/api/audit` |
| CSRF | Origin/Host comparison on cookie-authenticated mutations; cross-site upload → 403, cross-site plan change → 403 |
| Rate limiting | Per-IP fixed window; public checker 15/min, signed-in 20/min, API key 20/min; asserted in the live suite |
| Quota **before** paid work | `checkQuota()` runs before OCR/model; exhausted plan → **402** with a named limit and a next step, never a 500 |
| Prompt-injection resistance | OCR text is declared untrusted in the prompt, the response is schema-validated, and fusion refuses GENUINE without a passing identifier check — `tests/model-contract.test.ts`, `tests/fusion.test.ts` |
| Headers | CSP (no third-party origins), `nosniff`, HSTS, `frame-ancestors`, referrer policy, permissions policy — asserted in the live suite |
| No secret in a log or a response | `aiDiagnostics()` exposes an enum-classified reason and `attempt-N` labels only; `/api/health` masks model ids unless `SENTINEL_MODEL_VERBOSE=true`; `/api/doctor` reports variable *names* and statuses, never values — asserted in `tests/doctor.test.ts` and in the live suite |
| Failures are explained, never blank | `/api/auth/*` translates driver codes (`ECONNREFUSED`, `28P01`, …) into `503 DATABASE_UNREACHABLE` with a hint, logs one structured line with no connection string, and rethrows anything unrecognised rather than mislabelling it — `tests/auth-errors.test.ts` |

---

## 4. Code quality

- **Typed end to end.** `strict` TypeScript, `tsc --noEmit` in CI, no `any` in
  domain modules. Zod schemas validate every request body and every model response.
- **Layered, not monolithic.** `lib/` holds domain logic with no React and no HTTP;
  `app/api/*` holds transport and policy; `components/` holds presentation. The
  one 700-line file (`lib/forensics.ts`) is a parser library, exported function by
  function, and has its own conformance test.
- **Comments explain *why*.** See `app/api/analyze/sample/route.ts` (why each sample
  run gets its own workspace), `lib/documents.ts` (why the MRZ candidate must be the
  full 44-character line), `lib/client/image-prep.ts` (why optimisation is skipped
  when it would not help).
- **Architecture:** see the *Layout* and *Data flow* sections of the README.

---

## 5. Testing

| Suite | Count | Command | Server needed |
| --- | --- | --- | --- |
| Unit (Vitest) | 123 | `npm run test:unit` | no |
| Forensic parser conformance | 19 | `npm run test:forensics` | no |
| End-to-end | 116 | `npm run test:e2e` | yes |

The unit tests are not decoration: writing them found and fixed five real defects
in this codebase.

1. The **ICAO 9303 composite check digit** was computed without the optional-data
   digit, so a genuine passport MRZ could be rejected — and the candidate window
   was compared against the wrong index.
2. `byteHistogram` returned 0–1000 weights while the near-duplicate threshold
   assumed a 0–1 distribution, so **near-duplicate detection never fired**.
3. `classifyModelFailure` matched "not supported" *before* checking for a location
   error, so a **region problem was reported as a missing model** and told the
   operator to change `SENTINEL_MODEL`.
4. `verdictFromScore` was unreachable dead code that returned `MANUAL_REVIEW` for
   every input; it now has one tested meaning, and still cannot return GENUINE.
5. **A configured deployment with an unreachable database returned a bare `500`
   with an empty body**, so the commonest post-setup failure told the operator
   nothing. The auth handler now distinguishes "not configured" from "database
   unreachable" and answers `503` with a hint and a structured log line.

---

## 6. Efficiency

| Lever | Implementation |
| --- | --- |
| Upload latency and model tokens | `lib/client/image-prep.ts` downscales to ~2000px on the device before the request; skipped for PDFs, small files and any failure |
| Parallel stage execution | OCR (on-node + Vision) and QR decoding run concurrently, each time-boxed |
| No model spend on the free tier | The public checker is model-free **by design**; `/api/analyze/layman` never calls a paid endpoint |
| Metering before spend | Quota and rate limits are checked before OCR/model work |
| Caching of known-bad engine state | An unavailable OCR engine is remembered for 5 minutes so uploads fail fast instead of burning the budget every time |
| Response size | Field counts and string lengths are capped in the schema, and the fusion output truncates lists |
| Model latency | Temperature 0, `maxRetries: 0`, per-attempt abort timeout, and an ordered fallback chain |

---

## 7. Accessibility

- Semantic landmarks (`header`, `nav`, `main`, `section` with headings) and a skip
  link in the root layout.
- The upload zone is a labelled `role="button"` with `aria-describedby`, keyboard
  activation, and a name that states the selected file and size.
- The document picker is a real `radiogroup`; the reasoning panel is a proper
  disclosure (`aria-expanded` / `aria-controls`); the mobile nav closes on Escape
  and restores focus.
- Status is never colour alone: severity chips carry words, and the plain-language
  card restates the outcome as a sentence.
- `prefers-reduced-motion` disables every animation added by this feature set.
- `tests/accessibility.test.ts` enforces the static-checkable subset, so a refactor
  cannot quietly strip an accessible name.
- The sign-in choice is two `aria-pressed` cards, not colour-coded tabs, and every
  provider button carries both a visible word mark and `aria-label="Sign in with X"`.

---

## What is deliberately *not* claimed

- No issuer/registry integration (UIDAI, DigiLocker, VAHAN, ECI). Every claim that
  would need one is labelled **needs issuer check** on screen.
- No card processor, no email delivery, no biometrics or liveness.
- File forensics prove things about *files*. A skilful physical forgery
  photographed cleanly is out of scope, and the UI says so next to the verdict.
