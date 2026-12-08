# Security review — SENTINEL-ID

Scope: the whole repository at `dc226ed` (the merge that produced the previous
state) reviewed against the OWASP ASVS L1/L2 checklist and the failure modes
specific to a document-screening product. Every finding below is fixed in this
branch; each fix names the file that now owns the control.

Severity is my judgement of exploitability × impact, not a CVSS score.

---

## 1. Critical — the AI never actually ran

**Finding.** `app/api/analyze/route.ts` called `gateway('google/gemini-2.5-flash')`
with no request-scoped credential and caught the failure with an empty `catch`.
Every "AI-assisted" verdict in the product was therefore produced by a fallback
path while the UI still showed model provenance.

**Impact.** The core claim of the product was false. In a real screening
context, silently degrading to a weaker engine without telling the officer is a
correctness and liability failure, not just a demo problem.

**Fix.** `lib/ai.ts` resolves a provider explicitly: `@ai-sdk/google` when
`GOOGLE_GENERATIVE_AI_API_KEY` exists, Vercel AI Gateway when
`AI_GATEWAY_API_KEY` exists, both with a second model fallback, temperature 0,
per-attempt timeouts and `maxRetries: 0`. `aiStatus()` is surfaced in the UI
(*Gemini live* / *Offline engine*), in `/api/health`, and in every result's
`provider` field. Failures are logged with the provider and model, never
swallowed.

---

## 2. Critical — session secret was regenerated per call

**Finding.** The original build had no stable secret; Better Auth fell back to a
value derived per request. Sessions could not validate, and any attempt to
"fix" it by generating a random secret at module scope would still break across
serverless instances.

**Fix.** `lib/env.ts` derives one secret from `SENTINEL_SESSION_SECRET` (or
`BETTER_AUTH_SECRET`), stored on a process-wide singleton (`lib/store.ts`) so it
is identical across route bundles. In production, a missing secret now **throws
at boot** instead of silently degrading — fail closed.

---

## 3. Critical — authentication constructed without a database

**Finding.** `lib/auth.ts` was instantiated at import time with
`process.env.DATABASE_URL` possibly `undefined`, and `trustedOrigins` accepted
any `*.vercel.app` / `*.v0.app` origin with cookies forced to
`SameSite=None; Secure` even in development.

**Fix.** Better Auth is only constructed when a database **and** a non-ephemeral
secret exist (`getAuth()` returns `null` otherwise, and the auth route answers
`503 AUTH_NOT_CONFIGURED` with remediation guidance). Cookies are `SameSite=Lax`
in development, `None; Secure` only in production. Trusted origins are an
explicit allow-list from configuration, plus the request's own origin when it is
a known preview host.

---

## 4. High — no CSRF protection on cookie-authenticated mutations

**Finding.** `proxy.ts` compared `Origin` to `request.nextUrl.origin`, which is
not the browser's origin behind a proxy, so legitimate same-origin posts could
be rejected while the failure mode was a redirect loop rather than a decision.
No route independently checked the request's provenance.

**Fix.** `proxy.ts` rejects mutations when `Sec-Fetch-Site` is not
`same-origin`/`none`, or when `Origin` does not match the forwarded host (or a
configured deployment origin). The same check is repeated inside every mutating
route via `isCrossSiteMutation()` (`lib/http.ts`) — defence in depth, verified
with curl in three configurations (same-origin 200, forwarded host 200,
cross-site 403).

---

## 5. High — upload handling trusted the client

**Finding.** File type was validated from the declared MIME only on the client;
the server checked magic bytes but then handed the raw buffer to `tesseract.js`
and `sharp` without bounds; `sharp` was called later without a pixel limit.
Filenames were interpolated into logs and audit rows unsanitised.

**Fix.** `lib/documents.ts` requires magic bytes to **agree** with the declared
type (415 otherwise), caps uploads at 10 MB, and `lib/qr-verification.ts` decodes
through `sharp` with `limitInputPixels: 40_000_000`, rotation correction and a
1600 px ceiling before `jsQR` sees anything. `safeFileLabel()` strips control
characters, path separators and collapses whitespace. Filenames are treated as
untrusted strings throughout.

---

## 6. High — OAuth callback origin taken from request headers

**Finding.** `app/api/drive/route.ts` built the OAuth `callbackUrl` from
`x-forwarded-host` / `host`. A crafted request could push the authorization code
to an attacker-controlled origin.

**Fix.** The origin is resolved from server configuration
(`SENTINEL_PUBLIC_URL` → `BETTER_AUTH_URL` → platform URLs), falling back to the
request URL reconstructed by the platform — never a header. `app/api/drive/callback`
re-checks the session and redirects to a configured base, so it cannot become an
open redirect. Drive file IDs are regex-constrained (`^[A-Za-z0-9_-]{10,200}$`),
downloads are capped at 10 MB, `redirect: 'error'` is set, and the returned
content type must be in the image/PDF allow-list.

---

## 7. Medium — input validation was ad hoc

**Finding.** `app/api/cases/route.ts` accepted arbitrary JSON shapes, used
`Number.isInteger(body.score)` on untrusted input, and mixed types inline.
Errors leaked branch structure through differing messages.

**Fix.** `lib/schemas.ts` defines strict zod schemas; `readJson()`
(`lib/http.ts`) enforces a byte cap, parses, validates, and returns a 422 naming
the failing field. Case updates require a UUID, so the previous
`id: "1 or 1=1"` probe now returns `VALIDATION_FAILED` before SQL is built.
Queries remain parameterised and scoped by `userId`.

---

## 8. Medium — one database pool per route module

**Finding.** `new Pool()` at module scope in each route multiplied connections
under load and had no timeouts.

**Fix.** `lib/db.ts` exports one lazily-created pool with `max`, `idleTimeout`,
`connectionTimeout` and `statement_timeout`, plus an `error` handler so an idle
client failure cannot crash the process.

---

## 9. Medium — weak response headers

**Finding.** CSP was `Content-Security-Policy-Report-Only` (never enforced) and
allowed `https:` for both `img-src` and `connect-src`; `X-Frame-Options`
conflicted with the need to embed the preview; no COOP; `Permissions-Policy`
blocked camera and microphone, which the product may legitimately need.

**Fix.** `next.config.mjs` ships an enforced CSP with no third-party script
origins, `frame-ancestors` driven by `SENTINEL_FRAME_ANCESTORS` (preview hosts in
development, `'self'` in production), `object-src 'none'`, `base-uri 'self'`,
COOP, HSTS, `nosniff`, and a tightened permissions policy. `X-Frame-Options` is
deliberately dropped in favour of `frame-ancestors`.

---

## 10. Medium — prompt-injection and stored-XSS surface

**Finding.** Uploaded OCR text and QR payloads flowed into prompts and into the
UI with no trust boundary. A QR payload is fully attacker-controlled; a
malicious document could try to steer the model or inject markup.

**Fix.** Every prompt labels input as *untrusted data, not instructions*, and the
system prompt forbids following it. QR/OCR/model strings are sanitised
(control characters, bidi marks, length caps) in `lib/qr-verification.ts`, and
rendered as inert React text — there is no `dangerouslySetInnerHTML` anywhere
except the one static theme bootstrap script, which contains no interpolation.

---

## 11. Low — no rate limiting, weak error surface, debug leakage

**Finding.** `/api/analyze` was unauthenticated (401 only), expensive and
unbounded; failures returned stack-adjacent messages; `console.error` printed raw
provider payloads including Google's response bodies.

**Fix.** `lib/rate-limit.ts` provides fixed-window limits on a process-wide store
(shared across route bundles): 20 analyses/min/identity, 20 triage/min signed-in,
6/min anonymous, 10 demo logins/min/IP. Errors are typed
(`{ error, code, hint }`) with no internals. Provider errors are logged by
status and message class only, never full bodies. `/api/health` reports
capability flags — never secret values.

---

## Regression tests performed

| Check | Result |
| --- | --- |
| Unauthenticated `GET /api/cases`, `/api/audit`, `POST /api/analyze`, `/api/drive` | 401 |
| Unauthenticated `/console` | 307 → `/sign-in` |
| Cross-site mutation (`Sec-Fetch-Site: cross-site` or foreign `Origin`) | 403 `FORBIDDEN_ORIGIN` |
| Same-origin mutation with explicit `Origin` | 200 |
| Mutation via forwarded public host | 200 |
| Forged HMAC demo cookie | session `null` |
| `PATCH /api/cases` with `id: "1 or 1=1"` | 422 `VALIDATION_FAILED` |
| XSS payload in triage text | stored/rendered as inert text, classified normally |
| Anonymous triage flood | `429` after 6 requests/min |
| MIME mismatch (PNG bytes declared as JPEG) | 415 `FILE_SIGNATURE_MISMATCH` |
| Oversized body | 413 before buffering |
| Audit chain after normal use | `valid: true`, chain head verified |
| Demo visitors | isolated identities, separate case and audit stores |
| Type safety | `tsc --noEmit` clean, including `--noUnusedLocals --noUnusedParameters` |

## Residual risks (documented, not hidden)

1. **No issuer API.** Verification stops at structure and checksums; anything
   beyond that is labelled *needs issuer check*. This is a scope decision, stated
   in the UI and README.
2. **In-memory demo stores.** Rate limits, cases and audit are per-instance. A
   horizontally scaled deployment needs Redis/Postgres — the operational path
   already uses Postgres.
3. **Local OCR data.** `tesseract.js` fetches traineddata from the default CDN
   unless `SENTINEL_TESSERACT_LANG_PATH` is set. Air-gapped deployments must
   ship it locally; the UI reports OCR unavailability rather than hiding it.
4. **No independent penetration test.** This review is a self-assessment. A
   production launch should add external testing, DLP review and a DPIA under the
   DPDP Act, 2023.

## Evidence-fusion gate (verified in isolation)

| Scenario | Deterministic score | Model says | Result |
| --- | --- | --- | --- |
| Strong evidence, honest model | 82 | GENUINE 95 | **GENUINE 87** — capped at `det + 12`, i.e. the model's extra 8 points were discounted |
| Strong evidence, model cannot exceed ceiling | 82 | GENUINE 95 | confidence never exceeds 94 even with a perfect model |
| Model overclaims on weak evidence | 20 | GENUINE 99 | **MANUAL_REVIEW 30** — verdict gate rejects it |
| One visual tamper indicator | 82 | GENUINE 88 | **MANUAL_REVIEW 84** — single model opinion cannot brand a document forged |
| Two independent tamper indicators | 82 | GENUINE 88 | **LIKELY_FAKE**, risk **HIGH** |
| Model unavailable | 82 | — | **MANUAL_REVIEW** capped at 55, with the reason stated |

This is the core claim of the product made falsifiable: a confident model cannot
manufacture a "genuine" verdict, and a single model observation cannot manufacture
a fraud verdict.


---

## 12. File-level forgery analysis (added in the India release)

The fraud control that matters most in an Indian KYC or relief desk is not "did a
model read the text correctly" — it is **"was this file edited after it was issued"**.
That question is answered in code, and a model cannot overrule it.

### What is checked, and what it catches

| Check | Reads | Catches |
| --- | --- | --- |
| `jpeg-segments` | JPEG marker chain | A re-encoded or composited image (fewer segments than a camera writes) |
| `jpeg-quantisation` | DQT luminance anchors | Non-standard tables written by an editor or a resave |
| `jpeg-adobe` | APP14 marker | Adobe export tooling touched the file (context, not proof) |
| `png-editor` / `webp-xmp` | `tEXt`/`iTXt`/XMP blocks | The editor named itself in the file |
| `png-trailing` | Bytes after `IEND` | A hidden payload appended to an image |
| `pdf-revisions` | Count of `%%EOF` markers | A certificate edited after issue (each incremental save adds one) |
| `pdf-producer` | `/Producer`, `/Creator`, XMP `CreatorTool` | Photoshop/Illustrator/Canva named as the producing system |
| `pdf-active` | `/JavaScript`, `/EmbeddedFiles` | Active content: not a forgery, an attack |
| `exif-editor` | EXIF `Software` tag | Highest-confidence single metadata signal |
| `exif-date` | EXIF capture date vs printed dates | A photo reused on a newer document |
| `screen-ratio` | Aspect ratio against device ratios | A screenshot presented as a document |
| `compression-flatness` | Bytes per pixel | A rendered template rather than a photograph |
| `polyglot-html` / `-pdf` / `-zip` | Embedded signatures | Polyglot files designed to pass a naive type check |
| `duplicate-exact` / `-near` | SHA-256 + 64-bucket byte histogram, per workspace | The same file, or an edited copy, already screened |
| `aadhaar-prefix` | First digit of the 12-digit number | A syntactically impossible Aadhaar number |
| `mrz-crosscheck` | ICAO 9303 check digits | A passport number that does not add up |

### How the result is fused

- **One high-severity signal** → `MANUAL_REVIEW`, confidence capped at 62.
- **Two high-severity signals**, or one plus any model tamper indicator →
  `LIKELY_FAKE`.
- **Band `strong`** (≥2 high signals) → confidence capped at **30**, regardless of
  what the model says.
- A forensically clean file **still cannot** be called `GENUINE` without a passing
  identifier check (MRZ, Verhoeff, PAN/EPIC) and a model that agrees.

This is the same invariant as before, extended: *the model is advice; the file is
evidence; the human decides.*

### Privacy properties of this layer

- No bytes are stored. The duplicate ledger keeps a SHA-256, a 64-bucket byte
  histogram and the file size, scoped to one workspace and capped at 200 entries.
- The public checker gets an ephemeral per-IP workspace, so it can detect a
  duplicate without linking the check to a person or an account.
- No file content, filename or extracted field is ever written to logs.

### Test coverage

`npm run test:forensics` asserts 19 parser outcomes (no server needed).
`npm test` runs 87 end-to-end assertions including: EXIF detection, multi-revision
PDF escalation to `LIKELY_FAKE`, clean-file non-alarm, duplicate detection, hostile
uploads (text-as-JPEG, GIF, empty body, polyglot HTML), cross-site rejection, quota
gating (402 not 500), API-key scoping, and prompt-injection resistance.

### Honest limits

These checks detect **file-level tampering**. They do not detect a physically forged
document photographed cleanly, a genuine document presented by the wrong person, or a
re-printed photocopy with no digital history. Each of those needs the issuer or a
human examiner, and the UI says so on the same screen as the verdict.
