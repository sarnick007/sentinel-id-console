# SENTINEL-ID — commercial architecture

How the SaaS layer is put together, what is real in this build, and what a
production integration still has to add. Written for an engineer taking this
over, not for a pitch deck.

---

## 1. What the customer buys

Everything a plan can do is declared once in **`lib/plans.ts`**. The marketing
page, `/pricing`, the billing screen, the API route gates and the CI assertions
all read that same object, so a plan cannot be advertised with one limit and
enforced with another.

Prices are in Indian rupees, per workspace per month, **excluding 18% GST**. A GSTIN
invoice is issued on request and government departments can pay against a purchase
order.

| Plan | Price | Seats | Screenings / mo | Triages / mo | API calls / mo | Retention |
| --- | --- | --- | --- | --- | --- | --- |
| Pilot | free 30 days | 2 | 100 | 300 | 1,000 | session only |
| Desk | ₹499 / mo | 5 | 1,500 | 6,000 | 25,000 | 90 days |
| Institution | ₹2,499 / mo | 25 | 12,000 | 40,000 | 2,00,000 | 180 days |
| Sovereign | from ₹1,49,000 / yr | unlimited | negotiated | negotiated | negotiated | up to 365 days |

Annual billing is 17% below monthly on the self-serve paid tiers. Sovereign is a
negotiated engagement (SSO, in-India or on-premise model endpoint, DPDP Act 2023
data-flow map, contractual residency).

The ladder is deliberately budget-first: a branch desk pays less per month than the
cost of one wasted reviewer-hour per week, and the pricing page shows the per-case
arithmetic (about ₹0.07 per case on Desk at full volume) so a finance officer can
approve it without a business case document.

Currency handling lives in `formatINR()` in `lib/plans.ts`, which uses Indian digit
grouping (`₹2,49,000`, not `₹249,000`). There is no multi-currency layer in this
build; a non-INR deployment would add a currency field to the plan catalogue and a
single formatter swap, not a rewrite.

---

## 2. Request lifecycle for a metered call

```
POST /api/triage
  │
  ├─ proxy.ts .............. size ceiling, security headers, cross-site rejection
  ├─ route ................. isCrossSiteMutation() as a second line of defence
  ├─ auth .................. Bearer snl_live_… (workspace key) OR signed session
  │    └─ invalid key → 401 · missing scope → 403
  ├─ quota gate ............ checkQuota(workspace,'triage')
  │    └─ exceeded → 402 PLAN_QUOTA_EXCEEDED  (before any OCR or model spend)
  ├─ rate limit ............ 20/min per identity, 6/min anonymous
  ├─ work .................. deterministic checks → assist model (time-boxed)
  ├─ audit ................. appendAudit(...) hash-chained per actor
  └─ meter ................. recordUsage(...) → { used, limit } in the response
```

The order matters: **billing gates run before model spend and after validation**,
so a workspace cannot cost the operator money beyond its plan, and a request that
fails validation is never billed.

---

## 3. State and persistence

Demo mode (default when `DATABASE_URL` or `SENTINEL_SESSION_SECRET` is absent)
keeps everything in `globalThis` via **`lib/store.ts`**:

| Map | Contents | TTL |
| --- | --- | --- |
| `workspaces` | name, plan, members, billing email | process lifetime |
| `usage` | per workspace per month: screening / triage / api | process lifetime |
| `apiKeys` | SHA-256 of the token, last4, scopes, revocation | process lifetime |
| `cases` | case queue rows | 12 h |
| `audit` | hash-chained entries per actor | 12 h |
| `rate` | fixed-window buckets | per window |

`globalThis` is not decoration: Next.js bundles each route and page separately,
so a module-level `Map` is *not* shared between a route handler and a server
component in the same process. Demo state that matters for a walkthrough must
hang off the global.

Operational mode needs five tables that do not exist yet:

```sql
create table workspace (
  id text primary key,
  name text not null,
  plan text not null default 'pilot',
  seats int,
  "billingEmail" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create table workspace_member (
  "workspaceId" text not null references workspace(id) on delete cascade,
  "userId" text not null references "user"(id) on delete cascade,
  role text not null check (role in ('OWNER','ADMIN','ANALYST','VIEWER')),
  status text not null default 'active',
  "addedAt" timestamptz not null default now(),
  primary key ("workspaceId", "userId")
);

create table usage_counter (
  "workspaceId" text not null references workspace(id) on delete cascade,
  period text not null,               -- 'YYYY-MM'
  kind text not null,                 -- screening | triage | api
  used bigint not null default 0,
  primary key ("workspaceId", period, kind)
);

create table api_key (
  id text primary key,
  "workspaceId" text not null references workspace(id) on delete cascade,
  name text not null,
  hash text not null unique,          -- sha256 of the full token
  last4 text not null,
  scopes text[] not null default '{screen,triage}',
  "createdAt" timestamptz not null default now(),
  "lastUsedAt" timestamptz,
  "revokedAt" timestamptz
);

create table subscription_event (
  id text primary key,
  "workspaceId" text not null references workspace(id) on delete cascade,
  from_plan text,
  to_plan text not null,
  source text not null,               -- self-serve | invoice | webhook
  "createdAt" timestamptz not null default now()
);
```

`document_job` and `audit_event` from `0001_init.sql` already exist; both should
gain a nullable `workspaceId` so the queue and the ledger are scoped to the
buying organisation rather than to an individual.

The interface to swap is deliberately narrow — three functions in
`lib/workspace.ts`: `workspaceFor`, `usageFor` / `recordUsage`, and the API-key
functions. No route handler imports the storage directly.

---

## 4. Billing integration

**What this build does:** a plan change validates the request, checks the caller's
role, updates the workspace, appends an audit event and returns
`billing.status: 'pending-payment'` with a plain-language note. No money moves and
no card data is ever handled by this application.

**What a production integration must do instead:**

1. `POST /api/workspace/plan` creates a hosted checkout session at the billing
   provider (Stripe, Paddle, Razorpay) and returns the redirect URL. The plan must
   **not** change in this step.
2. A signed webhook (`checkout.session.completed`, `invoice.paid`,
   `customer.subscription.updated|deleted`) flips the plan, writes a
   `subscription_event`, maps the provider's price id back to a `PlanId`, and
   returns 2xx fast. Verify the signature against the raw body.
3. Webhooks are idempotent on the provider event id, and a replay must not double
   count anything.
4. Dunning: on `invoice.payment_failed`, keep the workspace on the paid plan for a
   grace window, then downgrade to Pilot. Say so in the UI before it happens.
5. The quota gate stays exactly as it is — the plan row is the only input, so
   billing logic never has to touch the request path.

The `billing.status` field already distinguishes `pending-payment` from
`downgraded`, so the UI does not need to change when the real provider lands.

---

## 5. Metering semantics

- **One screening** = one document that reached the analysis stage. Requests
  rejected by file-signature, size or document-type gates are not counted.
- **One triage** = one situation that produced a plan (assist model *or* offline
  rules). Validation failures are not counted.
- **One API call** = one authenticated request to a metered endpoint.
- Counters are per workspace **and per calendar month (UTC)**. The demo seeder
  produces stable sample usage keyed by workspace id + period so the billing
  screen is never empty in a walkthrough, and it is labelled `sample` in the UI.
- Counters are allowed to exceed the limit by the one request that crossed it, so
  support can see the overflow. Every subsequent request is refused with `402`.

---

## 6. Security notes specific to this layer

| Control | Implementation |
| --- | --- |
| API key storage | SHA-256 hash only; the plaintext is returned once and never logged |
| API key scope | `screen`, `triage`, `cases:read`, `audit:read`; enforced per route |
| Key revocation | immediate, effective on the next request, audited |
| Workspace isolation | every query/filter is by `workspaceId` from the authenticated identity, never from the request body |
| Seat limits | enforced at invite time against the plan, not at login |
| Role checks | plan changes and member removal require `OWNER`/`ADMIN` |
| CSRF | `isCrossSiteMutation` in every mutation handler, plus `proxy.ts` |
| Enumerating other workspaces | impossible: no endpoint accepts a workspace id from the caller |
| Quota bypass | the gate runs before work; the counter is also re-read after, so a race can at worst over-serve by one request |

Residual risks that remain true of this build:

- Demo state is per-process; a multi-instance deployment without Postgres will
  show different counters per instance.
- Rate limiting is in-memory; use a shared store (Redis/Upstash) before scaling out.
- There is no email delivery, so "invited" is a recorded intent, not a sent mail.
- No card processor is wired in, so a plan change is a provisioning event, not a
  payment.

---

## 7. Vendor neutrality

The public surface names no model provider. `/api/health` reports
`model: "assist model configured"` and `attempt-1…n` unless
`SENTINEL_MODEL_VERBOSE=true` is set for an operator debugging a specific
deployment. `.env.example`, the privacy policy and every marketing page describe a
"third-party assist-model provider". This is deliberate: the deployment can move
between providers, regions or a self-hosted endpoint without the website becoming
wrong.

---

## 8. CI

`.github/workflows/ci.yml` runs two jobs:

- `verify` — typecheck, production build, boots the app, asserts health, triage,
  401 on `/api/cases`, 403 on a cross-site demo login.
- `demo_workspace` — boots the app, provisions a demo workspace, issues an API key,
  runs triage over Bearer auth, asserts 401 for an invalid key, forces the
  workspace onto the free plan and asserts the billing gate answers **402** instead
  of 500, asserts 403 for a cross-site plan change, and greps every public page for
  vendor or marketing leakage.

Each job starts its own server and kills it by pid, because a GitHub runner hangs
if a spawned server survives the step; that is also why the workspace assertions
live in `demo_workspace` rather than the `verify` smoke test.

Both jobs run with no external credentials, so a contributor can reproduce them
locally.
