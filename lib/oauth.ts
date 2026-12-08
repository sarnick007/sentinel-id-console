/**
 * Sign-in provider catalogue.
 *
 * One list, read by the auth server (to build `socialProviders`) and by the
 * sign-in UI (to render the buttons). A provider appears only when both halves of
 * its credential pair are present, so the page never shows a button that would
 * fail at the first redirect.
 *
 * Nothing here is sent to the browser except the provider **id** and its label —
 * client ids and secrets stay server-side, and the OAuth exchange happens on the
 * server, so the strict CSP is untouched.
 */

export type ProviderId =
  | 'google'
  | 'microsoft'
  | 'github'
  | 'apple'
  | 'linkedin'
  | 'gitlab'
  | 'slack'
  | 'discord'
  | 'facebook'

export type ProviderDefinition = {
  id: ProviderId
  label: string
  /** Short form used on a narrow button. */
  short: string
  /** Env var names for the credential pair, in the order they are documented. */
  clientIdEnv: string
  clientSecretEnv: string
  /** Two-word description used in the docs table. */
  description: string
}

export const PROVIDERS: ProviderDefinition[] = [
  {
    id: 'google',
    label: 'Continue with Google',
    short: 'Google',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    description: 'Personal Gmail and Google Workspace accounts',
  },
  {
    id: 'microsoft',
    label: 'Continue with Microsoft',
    short: 'Microsoft',
    clientIdEnv: 'MICROSOFT_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_CLIENT_SECRET',
    description: 'Outlook, Office 365 and Entra ID work accounts',
  },
  {
    id: 'github',
    label: 'Continue with GitHub',
    short: 'GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    description: 'Developer and engineering teams',
  },
  {
    id: 'apple',
    label: 'Continue with Apple',
    short: 'Apple',
    clientIdEnv: 'APPLE_CLIENT_ID',
    clientSecretEnv: 'APPLE_CLIENT_SECRET',
    description: 'Sign in with Apple ID',
  },
  {
    id: 'linkedin',
    label: 'Continue with LinkedIn',
    short: 'LinkedIn',
    clientIdEnv: 'LINKEDIN_CLIENT_ID',
    clientSecretEnv: 'LINKEDIN_CLIENT_SECRET',
    description: 'Professional identity for institutional buyers',
  },
  {
    id: 'gitlab',
    label: 'Continue with GitLab',
    short: 'GitLab',
    clientIdEnv: 'GITLAB_CLIENT_ID',
    clientSecretEnv: 'GITLAB_CLIENT_SECRET',
    description: 'Self-hosted-friendly developer accounts',
  },
  {
    id: 'slack',
    label: 'Continue with Slack',
    short: 'Slack',
    clientIdEnv: 'SLACK_CLIENT_ID',
    clientSecretEnv: 'SLACK_CLIENT_SECRET',
    description: 'Workspace-based team sign-in',
  },
  {
    id: 'discord',
    label: 'Continue with Discord',
    short: 'Discord',
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    description: 'Community and support desks',
  },
  {
    id: 'facebook',
    label: 'Continue with Facebook',
    short: 'Facebook',
    clientIdEnv: 'FACEBOOK_CLIENT_ID',
    clientSecretEnv: 'FACEBOOK_CLIENT_SECRET',
    description: 'Meta accounts, where policy allows',
  },
]

/** A provider is usable only when both credentials are present and non-empty. */
export function providerConfigured(provider: ProviderDefinition): boolean {
  const id = (process.env[provider.clientIdEnv] ?? '').trim()
  const secret = (process.env[provider.clientSecretEnv] ?? '').trim()
  return Boolean(id && secret)
}

/**
 * Providers this deployment can actually offer. Order follows the catalogue, so
 * the most useful button is first and the UI is stable across deploys.
 */
export function enabledProviders(): ProviderDefinition[] {
  return PROVIDERS.filter(providerConfigured)
}

/** The ids only — this is the shape the client component needs. */
export function enabledProviderIds(): ProviderId[] {
  return enabledProviders().map((provider) => provider.id)
}

/**
 * The exact redirect URI to register at each provider's console. Getting this
 * wrong is the single most common reason a first OAuth login fails, so it is
 * derived from the same base URL Better Auth uses, not hand-written in docs.
 */
export function callbackUrl(provider: ProviderId, baseUrl: string) {
  return `${baseUrl.replace(/\/+$/, '')}/api/auth/callback/${provider}`
}
