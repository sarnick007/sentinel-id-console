# Sign-in and the Vercel environment variables

Two separate problems, answered in order. Everything here is copy-pasteable.

---

## Part 1 — Sign-in: email, or any provider you have credentials for

### What the page does now

`/sign-in` and `/sign-up` both open with one question, because a returning user
and a first-time user need different things:

```
┌──────────────────────────┬──────────────────────────┐
│  I'm new here            │  I have an account       │
│  Create a workspace —    │  Sign in to your         │
│  30 days free, no card   │  workspace               │
└──────────────────────────┴──────────────────────────┘

[ Continue with Google ]
[ Continue with Microsoft ]
[ Continue with GitHub ]

───────────── or sign up with a work email ─────────────
Full name · Organisation · Work email · Password
```

- Picking **I'm new here** switches to the sign-up form and turns the social
  buttons into *"Sign up with …"*. Picking **I have an account** switches to
  sign-in. The choice is a two-button `aria-pressed` group, not a link buried in
  small print.
- A provider button appears **only when both halves of its credential are set**.
  A half-configured provider is skipped rather than shown and then failing at the
  redirect — the most common way an OAuth login dies.
- Account linking is on with `requireVerifiedEmail`: signing in with Google and
  later with GitHub on the same verified address lands in **one** workspace, not two.
- The marks are inline SVG. No external script, no icon CDN, so the strict
  `script-src 'self'` CSP is unchanged.

Supported providers (all verified against the installed Better Auth 1.7):

| Provider | Env vars | Register the app at |
| --- | --- | --- |
| Google | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | console.cloud.google.com → APIs & Services → Credentials |
| Microsoft | `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` | portal.azure.com → App registrations |
| GitHub | `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | github.com/settings/developers |
| Apple | `APPLE_CLIENT_ID` / `APPLE_CLIENT_SECRET` | developer.apple.com → Services ID |
| LinkedIn | `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` | linkedin.com/developers/apps |
| GitLab | `GITLAB_CLIENT_ID` / `GITLAB_CLIENT_SECRET` | gitlab.com/-/profile/applications |
| Slack | `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` | api.slack.com/apps |
| Discord | `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | discord.com/developers/applications |
| Facebook | `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET` | developers.facebook.com/apps |

### Steps to turn Google on (repeat per provider)

**1. In Vercel → Settings → Environment Variables, set all four:**

| Name | Value | Where to get it |
| --- | --- | --- |
| `DATABASE_URL` | the **pooled** Neon connection string | Neon → your project → Connect → *Pooled* |
| `SENTINEL_SESSION_SECRET` | `openssl rand -hex 32` | generate it yourself |
| `GOOGLE_CLIENT_ID` | `…apps.googleusercontent.com` | Google Cloud console → Credentials → OAuth client |
| `GOOGLE_CLIENT_SECRET` | `GOCSPX-…` | same screen, shown once |

Set all of them for **Production and Preview**. Mark the last three as
**Secret** type (write-only) — see Part 2 for why.

**2. In the Google console, add the exact redirect URI** for every domain you
will sign in from:

```
https://<your-prod-domain>/api/auth/callback/google
https://<your-project>.vercel.app/api/auth/callback/google
http://localhost:3000/api/auth/callback/google
```

One wrong character here is the single most common failure. The doctor tells you
whether the pair is set; the *provider* is what validates the callback, and it
reports the mismatch as `redirect_uri_mismatch` on the Google page.

**3. Redeploy.** Environment variables only apply to new deployments.

**4. Verify, in this order:**

```bash
curl -s https://<your-domain>/api/doctor | jq '.oauth, .headline'
# expect: { "configured": ["google"], "offered": true }

curl -s https://<your-domain>/api/health | jq '.capabilities.socialSignIn'
# expect: { "ok": true, "detail": "providers: google" }
```

Then open `/sign-in` — the button should be there. If it is not, the doctor says
which half is missing.

**5. If you want a department to use Microsoft/Entra instead**, set the two
`MICROSOFT_*` values the same way. The button appears next to Google; no code
change and no redeploy of anything but the environment.

### Note on Apple

Apple is supported but needs a JWT-signed client secret that expires every six
months. If you enable it, put a rotation reminder in your calendar; an expired
Apple secret fails with `invalid_client`.

---

## Part 2 — The Vercel "Needs Attention" badges

### What the badge means (and what it does not)

**It does not mean your deployment is broken.** Vercel badges a variable when it
is a hygiene risk, not when the app is misconfigured. In your screenshot all
eleven flagged variables are owned by the **Neon integration**, and the badge is
`readable-secret`: a credential-shaped value stored as a normal, revealable
variable instead of a write-only **Secret**.

There is also a trigger worth knowing about: **the `Needs Attention` filter in the
top-right of your screenshot is itself a filter.** It is showing you only the
variables that have a badge. Clearing or changing that dropdown shows the rest —
if `GOOGLE_CLIENT_ID`, `SENTINEL_SESSION_SECRET` or `DATABASE_URL` are not in this
list, they are either already clean or not present at all.

### Which of your eleven variables this app actually reads

Exactly **one**: `DATABASE_URL` (pooled). Everything else in that list is a Neon
extra (`POSTGRES_URL`, `PGPASSWORD`, `NEON_AUTH_BASE_URL`, `POSTGRES_PRISMA_URL`…)
that no code path in this repository reads.

Verify it any time:

```bash
curl -s https://<your-domain>/api/doctor | jq '.summary, .findings[] | select(.status=="unused")'
```

### The fix, in order of value

**1. Read the app's own verdict first — 30 seconds.**

```bash
curl -s https://<your-domain>/api/doctor | jq
```

It reports, per variable: present, usable, what it does, and what breaks without
it. It never prints a value. Its `headline` is the only sentence you need to act
on:

- *"No misconfiguration found… running in demo mode"* → the eleven badges are
  Neon hygiene, and you can ignore all of them.
- *"…variables need attention: X, Y"* → those are the real ones.

**2. Correct the two variables that are actually missing** (this is the most
likely cause of your login problem, not the badges):

| Variable | Why it matters | Symptom when missing |
| --- | --- | --- |
| `DATABASE_URL` | Without a database the app runs in deliberate demo mode; social sign-in is not offered and email sign-up is disabled | Sign-in page says accounts need a database |
| `SENTINEL_SESSION_SECRET` | Without it, sessions are signed with a per-process ephemeral key | Sessions log out on every redeploy, and across instances |

Both, or neither. One without the other is the one combination the doctor calls
an error, and it is the most common real mistake.

**3. Mark the credential variables as Secret (not Config).**

Per variable → ⋯ → Edit → set the type to **Secret** → Save → redeploy.
Apply it to `DATABASE_URL`, `SENTINEL_SESSION_SECRET`, every `*_CLIENT_SECRET`,
and `GOOGLE_GENERATIVE_AI_API_KEY` / `GOOGLE_VISION_API_KEY`. Leave
`SENTINEL_PUBLIC_URL` as **Config** so it stays readable.

Secret values cannot be read back after saving. That is the point: it is what
made the difference for Vercel's own customers in the April 2026 incident, where
only non-sensitive variables were readable. Vercel cannot make a *Development*
variable a Secret (Development is meant to be pulled to a laptop) — Production +
Preview only, which is all a deployment needs.

**4. Delete the variables nothing reads.** Safe: `POSTGRES_URL`,
`POSTGRES_URL_NON_POOLING`, `POSTGRES_URL_NO_SSL`, `POSTGRES_PRISMA_URL`,
`POSTGRES_PASSWORD`, `PGPASSWORD`, `NEON_AUTH_BASE_URL`. The Neon integration may
re-create them; that is harmless, and deleting them again costs nothing.

⚠️ **Do not delete `DATABASE_URL`.** In your list it sits *between* the Neon extras
and looks like one of them. It is the only one the app reads.

**5. Rotate, if you want the badge gone rather than understood.** Neon →
project → Settings → *Reset password*, then update `DATABASE_URL` in Vercel and
redeploy immediately. Do this in a quiet window: there is a short gap where the
old password is invalid and the new one is not deployed yet.

### If sign-in fails after you set the variables

The app now tells you which of these it is, rather than showing a blank screen.
`/api/auth/*` answers `503` with a machine-readable `code`:

| What you see | What it means | What to do |
| --- | --- | --- |
| `AUTH_NOT_CONFIGURED` / *"Hosted accounts are not enabled"* | `DATABASE_URL` or `SENTINEL_SESSION_SECRET` is absent, so the app is in demo mode on purpose | Set both, then redeploy |
| `DATABASE_UNREACHABLE` / *"The account database is unreachable"* | Both are set, but Postgres refused the connection: wrong host, paused Neon project, missing IP allow-list entry, or a rotated password | Run `/api/doctor` — it names `DATABASE_URL` as the fault; check the Neon project is running and the connection string is current |
| A redirect back to sign-in with `?error=` | Credentials are fine but the callback URL does not match | Add the exact `…/api/auth/callback/<provider>` URI in the provider console |

That distinction matters in practice: "I set the variables and it still does not
work" is almost always the second row, and it is a database reachability problem,
not a sign-in configuration problem. The server logs a single structured line,
`{"event":"auth.database_unreachable","code":"…"}`, with no connection string in it.

### Why you should not "clear all badges" blindly

Rotating `DATABASE_URL` without redeploying takes production down. Marking a
variable Secret makes it unreadable forever. Neither action makes the application
more correct — the only question that matters is the one `/api/doctor` answers.

---

## Reference — every variable this app reads

| Variable | Required | Effect when absent |
| --- | --- | --- |
| `DATABASE_URL` | for accounts | Demo mode; nothing persisted; social sign-in unavailable |
| `SENTINEL_SESSION_SECRET` | for accounts | Ephemeral per-process secret; sessions reset on deploy |
| `SENTINEL_PUBLIC_URL` | no | Falls back to the Vercel deployment URL |
| `GOOGLE_GENERATIVE_AI_API_KEY` (or `GEMINI_API_KEY`, `AI_GATEWAY_API_KEY`) | no | Visual review stage off; forensics + offline triage still run |
| `GOOGLE_VISION_API_KEY` (or `GOOGLE_API_KEY`) | no | On-node OCR only |
| `<PROVIDER>_CLIENT_ID` + `_CLIENT_SECRET` | no | That provider's button is not rendered |
| `SENTINEL_DEMO_MODE` / `SENTINEL_DEMO_LOGIN` / `SENTINEL_PUBLIC_DEMO` | no | Demo behaviour is the default |
| `SENTINEL_MODEL`, `SENTINEL_FALLBACK_MODEL`, `SENTINEL_MODEL_FALLBACKS` | no | Built-in model chain |
| `SENTINEL_FRAME_ANCESTORS` | no | `'self'` in production |
| `SENTINEL_OCR_LANGS`, `SENTINEL_TESSERACT_LANG_PATH` | no | `eng`, default CDN |
| `PGPOOL_MAX` | no | 5 connections |

Anything not in this table is not read by this application, whatever created it.
