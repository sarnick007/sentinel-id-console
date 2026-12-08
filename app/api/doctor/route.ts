import { pool } from '@/lib/db'
import { jsonOk } from '@/lib/http'
import { PROVIDERS, enabledProviders } from '@/lib/oauth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Deployment configuration doctor.
 *
 * The Vercel dashboard badges a variable as "Needs Attention" for hygiene reasons
 * (readable secret, not rotated, missing in one environment). That badge says
 * nothing about whether *this application* is configured correctly, and chasing it
 * is how people rotate a working key and take production down.
 *
 * This endpoint answers the question that actually matters: for each variable this
 * code reads, is the value present, is it usable, and what breaks if it is absent.
 * It reports presence and shape — never a value, never a fragment of one.
 *
 * `GET /api/doctor` returns the report; any HTTP status is 200 because the report
 * itself is the answer.
 */

type Status = 'ok' | 'missing' | 'invalid' | 'unused' | 'optional'

type Finding = {
  variable: string
  /** Does this application read it? */
  used: boolean
  status: Status
  /** What the variable does, in one sentence. */
  purpose: string
  /** What breaks without it. Never "nothing" — say what still works. */
  impact: string
  /** Concrete fix, when there is something to do. */
  fix?: string
}

const has = (name: string) => Boolean((process.env[name] ?? '').trim())
const value = (name: string) => (process.env[name] ?? '').trim()

/** A Postgres URL must name a database; the common error is a truncated paste. */
function looksLikePostgresUrl(raw: string) {
  try {
    const url = new URL(raw)
    return (url.protocol === 'postgres:' || url.protocol === 'postgresql:') && Boolean(url.hostname)
  } catch {
    return false
  }
}

/** Session secrets are used as HMAC keys; length is the only property we can check. */
function secretShape(raw: string) {
  if (raw.length < 32) return 'too-short' as const
  if (raw.length > 512) return 'too-long' as const
  return 'ok' as const
}

export async function GET() {
  const findings: Finding[] = []

  /* ---------------------------------------------------------- database */
  if (has('DATABASE_URL')) {
    findings.push({
      variable: 'DATABASE_URL',
      used: true,
      status: looksLikePostgresUrl(value('DATABASE_URL')) ? 'ok' : 'invalid',
      purpose: 'Postgres connection string for accounts, sessions and audit records.',
      impact: looksLikePostgresUrl(value('DATABASE_URL'))
        ? 'Hosted accounts and persistent audit records work.'
        : 'Accounts are disabled and the console runs in demo mode, because the URL cannot be parsed.',
      ...(looksLikePostgresUrl(value('DATABASE_URL'))
        ? {}
        : { fix: 'Paste the full URL from Neon: postgresql://user:password@host/db?sslmode=require' }),
    })
  } else if (has('SENTINEL_SESSION_SECRET') || has('BETTER_AUTH_SECRET')) {
    // A secret with no database is a genuine half-configuration: someone intended
    // hosted accounts and stopped halfway, which is worth flagging as an error.
    findings.push({
      variable: 'DATABASE_URL',
      used: true,
      status: 'invalid',
      purpose: 'Postgres connection string for accounts, sessions and audit records.',
      impact: 'A session secret is set but there is no database, so accounts cannot work and the app stays in demo mode.',
      fix: 'Either add DATABASE_URL (Neon: copy the pooled connection string), or remove the session secret and stay in demo mode deliberately.',
    })
  } else {
    findings.push({
      variable: 'DATABASE_URL',
      used: true,
      status: 'optional',
      purpose: 'Postgres connection string for accounts, sessions and audit records.',
      impact: 'Demo mode: the one-click workspace works fully, nothing is persisted, and social sign-in is unavailable.',
      fix: 'Set DATABASE_URL only if you want real accounts. Demo mode is a supported configuration, not a failure.',
    })
  }

  /* ------------------------------------------------------------ secrets */
  for (const name of ['SENTINEL_SESSION_SECRET', 'BETTER_AUTH_SECRET']) {
    if (!has(name) && name === 'BETTER_AUTH_SECRET') continue // alias, silent when absent
    if (!has(name)) {
      const halfConfigured = has('DATABASE_URL')
      findings.push({
        variable: name,
        used: true,
        status: halfConfigured ? 'invalid' : 'optional',
        purpose: 'Signs session cookies for hosted accounts.',
        impact: halfConfigured
          ? 'A database is configured but the secret is not, so hosted sessions cannot be signed securely.'
          : 'Demo mode generates an ephemeral per-process secret. Sessions reset on redeploy, which is expected without accounts.',
        fix: halfConfigured
          ? 'openssl rand -hex 32 → paste as SENTINEL_SESSION_SECRET (Secret type, Production + Preview), then redeploy.'
          : 'Only needed with DATABASE_URL. If you add accounts, generate one with openssl rand -hex 32.',
      })
      continue
    }
    const shape = secretShape(value(name))
    findings.push({
      variable: name,
      used: true,
      status: shape === 'ok' ? 'ok' : 'invalid',
      purpose: 'Signs session cookies for hosted accounts.',
      impact:
        shape === 'ok'
          ? 'Sessions survive deploys and work across instances.'
          : 'Sessions will be signed with a key weaker than the 32-byte minimum, or rejected outright.',
      ...(shape === 'ok'
        ? {}
        : { fix: 'Generate a fresh secret with openssl rand -hex 32, then redeploy.' }),
    })
  }

  /* ------------------------------------------------------- public URL */
  findings.push({
    variable: 'SENTINEL_PUBLIC_URL',
    used: true,
    status: has('SENTINEL_PUBLIC_URL') ? 'ok' : 'optional',
    purpose: 'Canonical origin used for OAuth callbacks, the sitemap and absolute links.',
    impact: has('SENTINEL_PUBLIC_URL')
      ? 'OAuth callbacks and canonical links use this origin.'
      : 'Falls back to the Vercel deployment URL, which is correct per deployment but not per domain.',
    ...(has('SENTINEL_PUBLIC_URL')
      ? {}
      : { fix: 'Set to your production origin, e.g. https://sentinel-id.example — no trailing slash.' }),
  })

  /* ------------------------------------------------------- model layer */
  const modelKey = ['GOOGLE_GENERATIVE_AI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'AI_GATEWAY_API_KEY', 'VERCEL_OIDC_TOKEN'].find(has)
  findings.push({
    variable: 'GOOGLE_GENERATIVE_AI_API_KEY',
    used: true,
    status: modelKey ? 'ok' : 'optional',
    purpose: 'Credential for the assist model (visual review + generative triage).',
    impact: modelKey
      ? 'The visual review stage runs, with a structured JSON contract.'
      : 'Everything still works: file forensics, on-node checks and offline triage. Every result states that the visual stage did not run.',
  })

  /* ------------------------------------------------------------- vision */
  findings.push({
    variable: 'GOOGLE_VISION_API_KEY',
    used: true,
    status: has('GOOGLE_VISION_API_KEY') || has('GOOGLE_API_KEY') ? 'ok' : 'optional',
    purpose: 'Google Cloud Vision OCR, run in parallel with the on-node engine.',
    impact:
      has('GOOGLE_VISION_API_KEY') || has('GOOGLE_API_KEY')
        ? 'Photographed pages (skew, shadow, watermark) read more reliably; the better read wins.'
        : 'On-node OCR only — excellent on flat scans, weaker on photographed pages.',
  })

  /* ------------------------------------------------------------ OAuth */
  const configured = enabledProviders()
  for (const provider of PROVIDERS) {
    const idSet = has(provider.clientIdEnv)
    const secretSet = has(provider.clientSecretEnv)
    if (!idSet && !secretSet) continue // not in use: do not add noise
    const ok = idSet && secretSet
    findings.push({
      variable: `${provider.clientIdEnv} + ${provider.clientSecretEnv}`,
      used: true,
      status: ok ? 'ok' : 'invalid',
      purpose: `${provider.short} sign-in — ${provider.description}.`,
      impact: ok
        ? `${provider.short} appears on the sign-in page and creates a workspace on first use.`
        : `${provider.short} does not appear on the sign-in page, because half of the credential pair is missing.`,
      ...(ok ? {} : { fix: `Set both ${provider.clientIdEnv} and ${provider.clientSecretEnv}, then redeploy.` }),
    })
  }
  if (configured.length === 0) {
    findings.push({
      variable: 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET',
      used: true,
      status: 'optional',
      purpose: 'Social sign-in provider credentials.',
      impact: 'The sign-in page offers email only. Nothing is broken; there are simply no provider buttons.',
    })
  }

  /* ------------------------------------------------- vars nothing reads */
  const neonOnly = [
    'NEON_AUTH_BASE_URL',
    'PGPASSWORD',
    'POSTGRES_PASSWORD',
    'POSTGRES_URL',
    'POSTGRES_URL_NON_POOLING',
    'POSTGRES_URL_NO_SSL',
    'POSTGRES_PRISMA_URL',
    'POSTGRES_USER',
    'POSTGRES_HOST',
    'POSTGRES_DATABASE',
    'DATABASE_URL_UNPOOLED',
    'PGHOST',
    'PGUSER',
    'PGDATABASE',
  ]
  const unused = neonOnly.filter(has)
  for (const name of unused) {
    findings.push({
      variable: name,
      used: false,
      status: 'unused',
      purpose: 'Created by the Neon integration. No code path in this app reads it.',
      impact: 'Nothing. Deleting it from Vercel breaks nothing and removes one "Needs Attention" badge.',
      fix: 'Safe to delete. If you remove it and the Neon integration is still linked, it may be re-created — that is harmless.',
    })
  }

  const database = has('DATABASE_URL') ? await checkDatabase() : 'not-configured'
  // `invalid` means the value is present but unusable, or the configuration is half
  // done. Missing optional variables are not faults — the product is designed to run
  // without every integration, and saying otherwise would be dishonest.
  const blocking = findings.filter((finding) => finding.status === 'invalid')
  const optionalGaps = findings.filter((finding) => finding.status === 'optional')

  return jsonOk({
    ok: blocking.length === 0,
    checkedAt: new Date().toISOString(),
    mode: has('DATABASE_URL') && has('SENTINEL_SESSION_SECRET') ? 'operational' : 'demo',
    database,
    oauth: {
      configured: configured.map((provider) => provider.id),
      offered: configured.length > 0 && Boolean(has('DATABASE_URL')),
    },
    /**
     * The sentence to act on. One line, no jargon, and it never says "misconfigured"
     * when the deployment is perfectly fine in demo mode.
     */
    headline:
      blocking.length > 0
        ? `${blocking.length} variable${blocking.length === 1 ? '' : 's'} need attention: ${blocking
            .map((finding) => finding.variable)
            .join(', ')}. Nothing else is wrong.`
        : `No misconfiguration found. This deployment is running in ${has('DATABASE_URL') && has('SENTINEL_SESSION_SECRET') ? 'operational' : 'demo'} mode and every unset variable below is optional.`,
    findings,
    summary: {
      total: findings.length,
      ok: findings.filter((finding) => finding.status === 'ok').length,
      blocking: blocking.length,
      optional: optionalGaps.length,
      /** Variables created by an integration that no code path reads. Safe to delete. */
      unused: findings.filter((finding) => finding.status === 'unused').length,
    },
  })
}

async function checkDatabase(): Promise<'reachable' | 'unreachable'> {
  try {
    await pool().query('select 1')
    return 'reachable'
  } catch {
    return 'unreachable'
  }
}
