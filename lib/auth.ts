import { betterAuth } from 'better-auth'
import { runtimeConfig } from '@/lib/env'
import { pool } from '@/lib/db'
import { enabledProviders } from '@/lib/oauth'

/**
 * Better Auth is only constructed when a database + secret are configured.
 * Preview/demo deployments therefore cannot accidentally fall back to a
 * per-request secret (which silently broke every session) or hit the database.
 */

const toOrigin = (value?: string | null) => {
  const trimmed = value?.trim()
  if (!trimmed) return undefined
  const normalized = /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`
  return normalized.replace(/\/+$/, '')
}

const config = runtimeConfig()

export const baseURL =
  toOrigin(config.publicUrl) ??
  toOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ??
  toOrigin(process.env.VERCEL_URL) ??
  'http://localhost:3000'

const isPreviewHost = (hostname: string) =>
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname.endsWith('.vercel.app') ||
  hostname.endsWith('.v0.dev') ||
  hostname.endsWith('.v0.app') ||
  hostname.endsWith('.e2b.app')

const trustedOrigins = Array.from(
  new Set(
    [
      baseURL,
      'http://localhost:3000',
      'http://localhost:3001',
      toOrigin(process.env.SENTINEL_PUBLIC_URL),
      toOrigin(process.env.VERCEL_URL),
      toOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL),
      toOrigin(process.env.V0_RUNTIME_URL),
      toOrigin(process.env.V0_DEV_APP_URL),
      toOrigin(process.env.V0_BUILD_URL),
      toOrigin(process.env.V0_SANDBOX_URL),
    ].filter((origin): origin is string => Boolean(origin)),
  ),
)

function buildAuth() {
  return betterAuth({
    database: pool(),
    baseURL,
    secret: config.sessionSecret,
    trustedOrigins: async (request) => {
      if (!request) return trustedOrigins
      try {
        const url = new URL(request.url)
        return isPreviewHost(url.hostname) ? [...trustedOrigins, url.origin] : trustedOrigins
      } catch {
        return trustedOrigins
      }
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      modelName: 'session',
      expiresIn: config.sessionTtlSeconds,
      updateAge: 60 * 60,
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 12,
      // Without a shared store, keep the limiter in memory per instance.
      storage: 'memory',
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === 'production',
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        secure: process.env.NODE_ENV === 'production',
      },
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'],
      },
    },
    /**
     * Every provider whose credential pair is present (lib/oauth.ts). Built as a
     * plain object because Better Auth instantiates one handler per key; a provider
     * with a half-set credential is skipped rather than offered and then failing at
     * the first redirect.
     */
    socialProviders: Object.fromEntries(
      enabledProviders().map((provider) => [
        provider.id,
        {
          clientId: (process.env[provider.clientIdEnv] ?? '').trim(),
          clientSecret: (process.env[provider.clientSecretEnv] ?? '').trim(),
        },
      ]),
    ),
    account: {
      modelName: 'account',
      /**
       * Link a new provider to an existing account when the email matches *and*
       * the provider says the email is verified. Without this, someone who signed
       * up with Google and later used GitHub would get a second, empty workspace.
       * With it, a takeover would need control of a verified mailbox, not just a
       * matching address.
       */
      accountLinking: {
        enabled: true,
        trustedProviders: ['google', 'microsoft', 'github', 'gitlab', 'linkedin', 'slack'],
        requireVerifiedEmail: true,
      },
    },
    verification: { modelName: 'verification' },
  })
}

export type AuthInstance = ReturnType<typeof buildAuth>

let instance: AuthInstance | null = null

/**
 * Returns the configured Better Auth instance, or null when the deployment is
 * running in demo mode (no database). Callers must handle null explicitly.
 */
export function getAuth(): AuthInstance | null {
  if (!config.databaseConfigured || config.sessionSecretEphemeral) return null
  if (!instance) instance = buildAuth()
  return instance
}

/** Backwards-compatible export used by the Better Auth route handler. */
export const auth = new Proxy({} as AuthInstance, {
  get(_target, property) {
    const instance = getAuth()
    if (!instance) {
      throw new Error('AUTH_NOT_CONFIGURED: database credentials are required for account authentication.')
    }
    const value = Reflect.get(instance as object, property)
    return typeof value === 'function' ? value.bind(instance) : value
  },
})
