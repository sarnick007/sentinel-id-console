import { redirect } from 'next/navigation'
import { OfficerDashboard } from '@/components/officer-dashboard'
import { getSession } from '@/lib/session'
import { aiStatus } from '@/lib/ai'
import { runtimeConfig } from '@/lib/env'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Officer console',
  description: 'Evidence-first identity document screening and intent triage.',
}

export default async function ConsolePage() {
  const session = await getSession()
  if (!session) redirect('/sign-in')
  const config = runtimeConfig()

  return (
    <OfficerDashboard
      user={session}
      deployment={{
        mode: config.mode,
        databaseConfigured: config.databaseConfigured,
        aiConfigured: aiStatus() === 'ready',
        demoLoginEnabled: config.allowDemoLogin,
        publicDemoEnabled: config.allowPublicDemo,
        sessionSecretEphemeral: config.sessionSecretEphemeral,
      }}
    />
  )
}
