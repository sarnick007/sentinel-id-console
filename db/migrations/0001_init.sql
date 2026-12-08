-- SENTINEL-ID operational schema (Postgres / Neon).
-- Run once before enabling operational mode. Demo mode does not need this.
--
-- Design notes:
--  * All personal data lives behind a userId foreign key; every query is scoped.
--  * audit_event is append-only: the API never issues UPDATE or DELETE on it.
--  * documentHash is a SHA-256 of the uploaded bytes, never the bytes themselves.

create extension if not exists "pgcrypto";

-- Better Auth tables -------------------------------------------------------

create table if not exists "user" (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create table if not exists "session" (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references "user"(id) on delete cascade
);
create index if not exists session_user_idx on "session" ("userId");

create table if not exists "account" (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references "user"(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists account_user_idx on "account" ("userId");

create table if not exists "verification" (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

-- Application tables -------------------------------------------------------

create table if not exists document_job (
  id uuid primary key default gen_random_uuid(),
  "userId" text not null references "user"(id) on delete cascade,
  "fileName" text not null,
  "fileType" text not null,
  "documentType" text,
  status text not null check (status in ('REVIEW', 'ASSIGNED', 'RESOLVED')),
  score integer check (score between 0 and 100),
  verdict text check (verdict in ('GENUINE', 'LIKELY_FAKE', 'MANUAL_REVIEW')),
  "documentHash" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists document_job_user_idx on document_job ("userId", "updatedAt" desc);

create table if not exists audit_event (
  id uuid primary key default gen_random_uuid(),
  "userId" text not null references "user"(id) on delete cascade,
  "jobId" uuid references document_job(id) on delete set null,
  action text not null,
  detail text not null,
  "createdAt" timestamptz not null default now()
);
create index if not exists audit_event_user_idx on audit_event ("userId", "createdAt" desc);

-- Append-only guard: corrections are expressed as new events. -------------
create or replace function audit_event_immutable() returns trigger as $$
begin
  raise exception 'audit_event is append-only';
end;
$$ language plpgsql;

drop trigger if exists audit_event_no_update on audit_event;
create trigger audit_event_no_update before update or delete on audit_event
for each row execute function audit_event_immutable();
