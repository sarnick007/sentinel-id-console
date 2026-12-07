import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { DEMO_OFFICER, runtimeConfig } from '@/lib/env'

export type SessionUser = {
  id: string
  email: string
  name: string
  role: 'OFFICER' | 'ANALYST'
  /** How the session was established. Demo sessions never touch the database. */
  mode: 'database' | 'demo'
}

export const DEMO_COOKIE = 'sentinel_demo_session'
const DEMO_COOKIE_MAX_AGE = 12 * 60 * 60

type DemoClaims = {
  sub: string
  email: string
  name: string
  role: 'OFFICER' | 'ANALYST'
  iat: number
  exp: number
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url')

function sign(value: string, secret: string) {
  return createHmac('sha256', secret).update(value).digest('base64url')
}

export function createDemoToken(claims: Omit<DemoClaims, 'iat' | 'exp'>, ttlSeconds = DEMO_COOKIE_MAX_AGE) {
  const config = runtimeConfig()
  const now = Math.floor(Date.now() / 1000)
  const payload: DemoClaims = { ...claims, iat: now, exp: now + ttlSeconds }
  const body = b64url(JSON.stringify(payload))
  return `${body}.${sign(body, config.sessionSecret)}`
}

export function readDemoToken(token: string | undefined | null): DemoClaims | null {
  if (!token || token.length > 2048) return null
  const [body, signature] = token.split('.')
  if (!body || !signature) return null
  const config = runtimeConfig()
  const expected = sign(body, config.sessionSecret)
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as DemoClaims
    if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) return null
    if (!claims.sub || !claims.email) return null
    return claims
  } catch {
    return null
  }
}

/** Resolve the signed-in officer, or null. Database sessions win when configured. */
export async function getSession(): Promise<SessionUser | null> {
  const config = runtimeConfig()

  if (config.databaseConfigured) {
    try {
      const session = await auth.api.getSession({ headers: await headers() })
      if (session?.user?.id) {
        return {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name || session.user.email.split('@')[0],
          role: 'OFFICER',
          mode: 'database',
        }
      }
    } catch {
      // Database unreachable: fall through to demo cookie so triage still works.
    }
  }

  // A demo cookie is only meaningful when demo entry is enabled for this
  // deployment; otherwise a stale cookie must not grant access.
  if (!config.allowDemoLogin) return null
  const store = await cookies()
  const claims = readDemoToken(store.get(DEMO_COOKIE)?.value)
  if (!claims) return null
  return { id: claims.sub, email: claims.email, name: claims.name, role: claims.role, mode: 'demo' }
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession()
  if (!session) throw new UnauthorizedError()
  return session
}

export class UnauthorizedError extends Error {
  constructor() {
    super('Authentication required')
    this.name = 'UnauthorizedError'
  }
}

/**
 * Cookie attributes. SameSite=None is required for the sandboxed preview
 * iframe (cross-site), but only over HTTPS; plain-HTTP localhost uses Lax.
 */
export async function demoCookieOptions() {
  const requestHeaders = await headers()
  const proto = requestHeaders.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const secure = proto === 'https' || process.env.NODE_ENV === 'production'
  return {
    httpOnly: true as const,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    secure,
    path: '/',
    maxAge: DEMO_COOKIE_MAX_AGE,
  }
}

export function demoOfficer(): SessionUser {
  return { ...DEMO_OFFICER, mode: 'demo' }
}
