import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { enabledProviders } from '@/lib/oauth'
import { getSession } from '@/lib/session'
import { runtimeConfig } from '@/lib/env'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Create a workspace',
  description: 'Start a free SENTINEL-ID pilot workspace: both workflows, the evidence chain and API access.',
}

export default async function SignUpPage() {
  const session = await getSession()
  if (session) redirect('/console')
  const config = runtimeConfig()
  return (
    <AuthForm
      mode="sign-up"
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
