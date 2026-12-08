import { randomBytes } from 'node:crypto'
import { sharedState } from '@/lib/store'
import { enabledProviders } from '@/lib/oauth'

/**
 * Central runtime configuration.
 *
 * Everything is derived from the environment on demand (never cached across
 * cold starts in a way that hides misconfiguration) so that the app can fail
 * closed instead of silently degrading security.
 */

const isTruthy = (value?: string | null) => {
  if (!value) return false
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase())
}

const trimmed = (value?: string | null) => (value ?? '').trim()

/** Process-stable secret used only for ephemeral demo sessions. */
const getEphemeralSecret = () => {
  const state = sharedState()
  if (!state.ephemeralSecret) state.ephemeralSecret = randomBytes(32).toString('hex')
  return state.ephemeralSecret
}

export type RuntimeConfig = {
  /** Operational mode. Demo mode never persists personal data. */
  mode: 'demo' | 'operational'
  demoMode: boolean
  databaseUrl: string | null
  databaseConfigured: boolean
  /** Secret used to sign session cookies. */
  sessionSecret: string
  sessionSecretConfigured: boolean
  sessionSecretEphemeral: boolean
  sessionTtlSeconds: number
  /** Assist-model credential presence (routed through the AI Gateway). */
  aiConfigured: boolean
  primaryModel: string
  fallbackModel: string
  /** Additional model ids tried in order after the primary pair. */
  extraModels: string[]
  /** Public base URL when configured, otherwise inferred per request. */
  publicUrl: string | null
  /** Allow anonymous, non-persisted triage from the public landing page. */
  allowPublicDemo: boolean
  /** Allow the one-click demo officer login (never in production unless forced). */
  allowDemoLogin: boolean
  maxUploadBytes: number
  /** At least one social sign-in provider has a complete credential pair. */
  socialSignIn: boolean
  /** Which providers the sign-in page will offer. */
  socialProviders: string[]
  /** Google Cloud Vision OCR credential is present. */
  googleVision: boolean
}

/**
 * Default model pair. Gemini 2.5 Flash was deprecated for new API keys in late
 * 2026, so current Flash models are tried first and the still-available 2.5
 * Flash-Lite is the fallback. Override with SENTINEL_MODEL /
 * SENTINEL_FALLBACK_MODEL — the deployed console shows the resolved pair in
 * /api/health so a stale default is visible rather than silent.
 */
const DEFAULT_PRIMARY_MODEL = 'google/gemini-3.5-flash-lite'
const DEFAULT_FALLBACK_MODEL = 'google/gemini-2.5-flash-lite'

/** Optional extra attempts, tried in order after the primary pair. */
const parseModelList = (value?: string | null) =>
  (value ?? '')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean)

export function runtimeConfig(): RuntimeConfig {
  const databaseUrl = trimmed(process.env.DATABASE_URL) || null
  const configuredSecret = trimmed(process.env.SENTINEL_SESSION_SECRET) || trimmed(process.env.BETTER_AUTH_SECRET)
  const aiConfigured = Boolean(
    trimmed(process.env.AI_GATEWAY_API_KEY) ||
      trimmed(process.env.GOOGLE_GENERATIVE_AI_API_KEY) ||
      trimmed(process.env.VERCEL_OIDC_TOKEN),
  )

  const explicitMode = process.env.SENTINEL_DEMO_MODE
  const demoByDefault = !databaseUrl || !configuredSecret
  const demoMode = explicitMode === undefined || trimmed(explicitMode) === ''
    ? demoByDefault
    : isTruthy(explicitMode)

  const production = process.env.NODE_ENV === 'production'
  // Fail closed in production: a real deployment must supply its own secret.
  const ephemeral = !configuredSecret && !(production && !demoMode)
  if (!configuredSecret && production && !demoMode) {
    throw new Error('Server misconfigured: SENTINEL_SESSION_SECRET (or BETTER_AUTH_SECRET) is required in production.')
  }

  const allowDemoLoginEnv = process.env.SENTINEL_DEMO_LOGIN
  const allowDemoLogin = allowDemoLoginEnv === undefined ? demoMode : isTruthy(allowDemoLoginEnv)

  const publicUrl = trimmed(process.env.SENTINEL_PUBLIC_URL) || trimmed(process.env.BETTER_AUTH_URL) || null

  return {
    mode: demoMode ? 'demo' : 'operational',
    demoMode,
    databaseUrl,
    databaseConfigured: Boolean(databaseUrl),
    sessionSecret: configuredSecret || getEphemeralSecret(),
    sessionSecretConfigured: Boolean(configuredSecret),
    sessionSecretEphemeral: ephemeral,
    sessionTtlSeconds: Number(process.env.SENTINEL_SESSION_TTL_SECONDS ?? 8 * 60 * 60),
    aiConfigured,
    primaryModel: trimmed(process.env.SENTINEL_MODEL) || DEFAULT_PRIMARY_MODEL,
    fallbackModel: trimmed(process.env.SENTINEL_FALLBACK_MODEL) || DEFAULT_FALLBACK_MODEL,
    extraModels: parseModelList(process.env.SENTINEL_MODEL_FALLBACKS),
    publicUrl,
    allowPublicDemo: process.env.SENTINEL_PUBLIC_DEMO === undefined ? true : isTruthy(process.env.SENTINEL_PUBLIC_DEMO),
    allowDemoLogin,
    maxUploadBytes: 10 * 1024 * 1024,
    socialProviders: enabledProviders().map((provider) => provider.id),
    socialSignIn: enabledProviders().length > 0,
    googleVision: Boolean(trimmed(process.env.GOOGLE_VISION_API_KEY) || trimmed(process.env.GOOGLE_API_KEY)),
  }
}

export const DEMO_OFFICER = {
  id: 'demo-officer',
  email: 'demo@sentinel-id.app',
  name: 'Demo Officer',
  role: 'OFFICER' as const,
}

export const DEMO_CREDENTIALS = {
  email: 'demo@sentinel-id.app',
  password: 'sentinel-demo-2026',
} as const
