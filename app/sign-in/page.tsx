import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { getSession } from '@/lib/session'
import { runtimeConfig } from '@/lib/env'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Officer sign-in · SENTINEL-ID',
  description: 'Sign in to the SENTINEL-ID evidence-first screening console.',
}

export default async function SignInPage() {
  const session = await getSession()
  if (session) redirect('/')
  const config = runtimeConfig()
  return (
    <AuthForm
      accountsEnabled={config.databaseConfigured && !config.sessionSecretEphemeral}
      demoEnabled={config.allowDemoLogin}
    />
  )
}
