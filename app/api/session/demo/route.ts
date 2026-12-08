import { cookies } from 'next/headers'
import { DEMO_CREDENTIALS, runtimeConfig } from '@/lib/env'
import { clientKey, isCrossSiteMutation, jsonError, jsonOk } from '@/lib/http'
import { checkRateLimit } from '@/lib/rate-limit'
import { randomUUID } from 'node:crypto'
import { DEMO_COOKIE, createDemoToken, demoCookieOptions, demoOfficer } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * One-click demo entry. Disabled in production unless SENTINEL_DEMO_LOGIN=true
 * is set explicitly, so a live deployment can never be entered anonymously.
 */
export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return jsonError(403, 'FORBIDDEN_ORIGIN', 'Cross-site request rejected.')
  const limit = checkRateLimit(`demo-login:${clientKey(request)}`, 10, 60_000)
  if (!limit.ok) return jsonError(429, 'RATE_LIMITED', 'Too many demo sessions. Wait a minute and retry.')

  const config = runtimeConfig()
  if (!config.allowDemoLogin) {
    return jsonError(403, 'DEMO_LOGIN_DISABLED', 'Demo entry is disabled on this deployment.', 'Sign in with an officer account, or set SENTINEL_DEMO_LOGIN=true.')
  }

  const officer = demoOfficer()
  // Each visitor gets an isolated demo identity so their case ledger and audit
  // chain never mix with another visitor's walkthrough.
  const visitorId = `demo-${randomUUID()}`
  const token = createDemoToken({ sub: visitorId, email: officer.email, name: officer.name, role: 'OFFICER' })
  const store = await cookies()
  store.set(DEMO_COOKIE, token, await demoCookieOptions())

  return jsonOk({
    session: { ...officer, id: visitorId },
    hint: {
      email: DEMO_CREDENTIALS.email,
      password: DEMO_CREDENTIALS.password,
      note: 'Demo sessions are signed, non-persistent, and never write personal data.',
    },
  })
}

export async function DELETE() {
  const store = await cookies()
  store.set(DEMO_COOKIE, '', { ...(await demoCookieOptions()), maxAge: 0 })
  return jsonOk({ ok: true })
}
