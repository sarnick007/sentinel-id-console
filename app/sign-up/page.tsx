import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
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
      oauthEnabled={config.googleOAuth && config.databaseConfigured && !config.sessionSecretEphemeral}
      demoEnabled={config.allowDemoLogin}
    />
  )
}
