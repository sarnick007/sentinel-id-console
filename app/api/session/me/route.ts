import { jsonOk } from '@/lib/http'
import { getSession } from '@/lib/session'
import { runtimeConfig } from '@/lib/env'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  const config = runtimeConfig()
  return jsonOk({
    session: session
      ? { id: session.id, email: session.email, name: session.name, role: session.role, mode: session.mode }
      : null,
    deployment: {
      mode: config.mode,
      databaseConfigured: config.databaseConfigured,
      aiConfigured: config.aiConfigured,
      demoLoginEnabled: config.allowDemoLogin,
      publicDemoEnabled: config.allowPublicDemo,
      sessionSecretEphemeral: config.sessionSecretEphemeral,
    },
  })
}
