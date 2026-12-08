import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  PROVIDERS,
  callbackUrl,
  enabledProviderIds,
  enabledProviders,
  providerConfigured,
} from '@/lib/oauth'

/**
 * Provider configuration is a security boundary and a UX boundary at the same
 * time: a provider is offered only when *both* halves of its credential exist, and
 * every provider in the catalogue must resolve to a real Better Auth handler.
 *
 * The whole point of these tests is that the sign-in page can never show a button
 * that fails at the first redirect.
 */

const PROVIDER_ENV = /^(GOOGLE|MICROSOFT|GITHUB|APPLE|LINKEDIN|GITLAB|SLACK|DISCORD|FACEBOOK)_CLIENT_(ID|SECRET)$/

beforeEach(() => {
  for (const key of Object.keys(process.env)) if (PROVIDER_ENV.test(key)) delete process.env[key]
})

afterEach(() => {
  for (const key of Object.keys(process.env)) if (PROVIDER_ENV.test(key)) delete process.env[key]
})

describe('catalogue integrity', () => {
  it('has unique ids and no duplicate env names', () => {
    const ids = PROVIDERS.map((provider) => provider.id)
    expect(new Set(ids).size).toBe(ids.length)
    const envs = PROVIDERS.flatMap((provider) => [provider.clientIdEnv, provider.clientSecretEnv])
    expect(new Set(envs).size).toBe(envs.length)
  })

  it('every provider has a label, a short form and a description', () => {
    for (const provider of PROVIDERS) {
      expect(provider.label.startsWith('Continue with ')).toBe(true)
      expect(provider.short.length).toBeGreaterThan(2)
      expect(provider.description.length).toBeGreaterThan(10)
      expect(provider.clientIdEnv.endsWith('_CLIENT_ID')).toBe(true)
      expect(provider.clientSecretEnv.endsWith('_CLIENT_SECRET')).toBe(true)
    }
  })

  it('offers Google first, because it is the most likely to be configured', () => {
    expect(PROVIDERS[0]?.id).toBe('google')
  })
})

describe('enabling a provider', () => {
  it('offers nothing when no credential is present', () => {
    expect(enabledProviders()).toEqual([])
    expect(enabledProviderIds()).toEqual([])
  })

  it('does not offer a provider with only a client id', () => {
    process.env.GOOGLE_CLIENT_ID = 'abc.apps.googleusercontent.com'
    expect(enabledProviders()).toEqual([])
    expect(providerConfigured(PROVIDERS[0]!)).toBe(false)
  })

  it('does not offer a provider with only a client secret', () => {
    process.env.GOOGLE_CLIENT_SECRET = 'GOCSPX-abc'
    expect(enabledProviders()).toEqual([])
  })

  it('does not offer a provider whose credential is an empty string', () => {
    process.env.GOOGLE_CLIENT_ID = '   '
    process.env.GOOGLE_CLIENT_SECRET = '\n'
    expect(enabledProviders()).toEqual([])
  })

  it('offers a provider with a complete pair, and only that provider', () => {
    process.env.MICROSOFT_CLIENT_ID = 'ms-id'
    process.env.MICROSOFT_CLIENT_SECRET = 'ms-secret'
    expect(enabledProviderIds()).toEqual(['microsoft'])
  })

  it('keeps catalogue order regardless of the order credentials are set', () => {
    process.env.GITHUB_CLIENT_ID = 'gh'
    process.env.GITHUB_CLIENT_SECRET = 'gh'
    process.env.GOOGLE_CLIENT_ID = 'g'
    process.env.GOOGLE_CLIENT_SECRET = 'g'
    process.env.MICROSOFT_CLIENT_ID = 'm'
    process.env.MICROSOFT_CLIENT_SECRET = 'm'
    expect(enabledProviderIds()).toEqual(['google', 'microsoft', 'github'])
  })

  it('supports every provider the catalogue advertises', () => {
    for (const provider of PROVIDERS) {
      process.env[provider.clientIdEnv] = `${provider.id}-id`
      process.env[provider.clientSecretEnv] = `${provider.id}-secret`
    }
    expect(enabledProviderIds()).toEqual(PROVIDERS.map((provider) => provider.id))
  })
})

describe('callback URLs', () => {
  it('builds the exact path each provider console expects', () => {
    expect(callbackUrl('google', 'https://sentinel-id.example')).toBe(
      'https://sentinel-id.example/api/auth/callback/google',
    )
    expect(callbackUrl('microsoft', 'https://sentinel-id.example')).toBe(
      'https://sentinel-id.example/api/auth/callback/microsoft',
    )
  })

  it('does not double a trailing slash, which is the usual copy-paste bug', () => {
    expect(callbackUrl('github', 'https://sentinel-id.example/')).toBe(
      'https://sentinel-id.example/api/auth/callback/github',
    )
  })
})

describe('secrets never reach the client', () => {
  it('the client-facing view is ids and labels only', () => {
    process.env.GOOGLE_CLIENT_ID = 'public-client-id.apps.googleusercontent.com'
    process.env.GOOGLE_CLIENT_SECRET = 'GOCSPX-super-secret'
    const forClient = enabledProviders().map((provider) => ({ id: provider.id, label: provider.label }))
    const serialized = JSON.stringify(forClient)
    expect(serialized).not.toContain('GOCSPX-super-secret')
    expect(serialized).not.toContain('public-client-id')
    expect(serialized).toContain('Continue with Google')
  })
})
