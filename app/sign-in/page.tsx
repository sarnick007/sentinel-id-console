import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { enabledProviders } from '@/lib/oauth'
import { getSession } from '@/lib/session'
import { runtimeConfig } from '@/lib/env'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Sign in',
  description: 'Sign in to your SENTINEL-ID workspace.',
}

export default async function SignInPage() {
  const session = await getSession()
  if (session) redirect('/console')
  const config = runtimeConfig()
  return (
    <AuthForm
      mode="sign-in"
      accountsEnabled={config.databaseConfigured && !config.sessionSecretEphemeral}
      providers={
        config.databaseConfigured && !config.sessionSecretEphemeral
          ? enabledProviders().map((provider) => ({ id: provider.id, label: provider.label }))
          : []
      }
      demoEnabled={config.allowDemoLogin}
    />
  )
}
