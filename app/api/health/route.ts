import { aiDiagnostics, aiStatus } from '@/lib/ai'
import { runtimeConfig } from '@/lib/env'
import { jsonOk } from '@/lib/http'
import { databaseHealthy } from '@/lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Liveness + honest capability report. Never exposes secrets or env values. */
export async function GET() {
  const config = runtimeConfig()
  const database = config.databaseConfigured ? await databaseHealthy() : false
  const ai = aiStatus()

  const capabilities = {
    screening: { ok: true, detail: 'deterministic engine + local OCR' },
    visualReview: { ok: ai === 'ready', detail: ai === 'ready' ? `Gemini via ${config.primaryModel}` : 'no model credential configured' },
    triage: { ok: true, detail: ai === 'ready' ? 'Gemini + offline fallback' : 'offline rules engine only' },
    accounts: { ok: config.databaseConfigured, detail: config.databaseConfigured ? 'Better Auth on Postgres' : 'demo sessions only' },
    persistence: { ok: database, detail: database ? 'Postgres reachable' : config.databaseConfigured ? 'configured but unreachable' : 'in-memory demo store' },
  }

  return jsonOk({
    status: 'ok',
    time: new Date().toISOString(),
    mode: config.mode,
    model: config.primaryModel,
    ai: { status: ai, ...aiDiagnostics() },
    capabilities,
    warnings: [
      ...(config.sessionSecretEphemeral ? ['Ephemeral session secret: demo sessions reset on redeploy/restart.'] : []),
      ...(ai !== 'ready' ? ['No Gemini credential: visual review and generative triage run in offline mode.'] : []),
      ...(config.demoMode ? ['Demo mode: personal data is never persisted.'] : []),
    ],
    retention: config.demoMode ? 'none' : 'configured per deployment policy',
  })
}
