import { redirect } from 'next/navigation'
import { OfficerDashboard } from '@/components/officer-dashboard'
import { getSession } from '@/lib/session'
import { aiStatus } from '@/lib/ai'
import { runtimeConfig } from '@/lib/env'
import { workspaceSnapshot } from '@/lib/workspace-view'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Workspace',
  description: 'Evidence-first document screening, intent triage, billing and audit.',
}

export default async function ConsolePage() {
  const session = await getSession()
  if (!session) redirect('/sign-in')
  const config = runtimeConfig()
  const workspace = workspaceSnapshot(session)

  return (
    <OfficerDashboard
      user={session}
      workspace={workspace}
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
