import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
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
      oauthEnabled={config.googleOAuth && config.databaseConfigured && !config.sessionSecretEphemeral}
      demoEnabled={config.allowDemoLogin}
    />
  )
}
