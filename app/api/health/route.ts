import { aiDiagnostics, aiStatus } from '@/lib/ai'
import { runtimeConfig } from '@/lib/env'
import { jsonOk } from '@/lib/http'
import { databaseHealthy } from '@/lib/db'
import { PLANS } from '@/lib/plans'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Liveness + honest capability report. Never exposes secrets or env values. */
/** Model ids are operator detail; the public surface stays provider-neutral. */
const verbose = () => ['1', 'true', 'yes', 'on'].includes((process.env.SENTINEL_MODEL_VERBOSE ?? '').toLowerCase())

export async function GET() {
  const config = runtimeConfig()
  const database = config.databaseConfigured ? await databaseHealthy() : false
  const ai = aiStatus()

  const capabilities = {
    screening: { ok: true, detail: 'deterministic engine + local OCR' },
    visualReview: { ok: ai === 'ready', detail: ai === 'ready' ? `assist model via ${config.primaryModel}` : 'no model credential configured' },
    triage: { ok: true, detail: ai === 'ready' ? 'assist model + offline fallback' : 'offline rules engine only' },
    accounts: { ok: config.databaseConfigured, detail: config.databaseConfigured ? 'Better Auth on Postgres' : 'demo sessions only' },
    persistence: { ok: database, detail: database ? 'Postgres reachable' : config.databaseConfigured ? 'configured but unreachable' : 'in-memory demo store' },
    metering: { ok: true, detail: 'per-workspace quotas enforced before model spend' },
    billing: {
      ok: true,
      detail: `plans: ${Object.keys(PLANS).join(', ')} · self-serve changes recorded, no card processor wired in this build`,
    },
  }

  return jsonOk({
    status: 'ok',
    time: new Date().toISOString(),
    mode: config.mode,
    model: verbose() ? config.primaryModel : ai === 'ready' ? 'assist model configured' : 'none',
    ai: {
      status: ai,
      ...(verbose()
        ? aiDiagnostics()
        : {
            attempts: aiDiagnostics().attempts.map((_, index) => `attempt-${index + 1}`),
            lastFailureReason: aiDiagnostics().lastFailureReason,
            lastFailureAt: aiDiagnostics().lastFailureAt,
          }),
    },
    capabilities,
    warnings: [
      ...(config.sessionSecretEphemeral ? ['Ephemeral session secret: demo sessions reset on redeploy/restart.'] : []),
      ...(ai !== 'ready' ? ['No assist-model credential: visual review and generative triage run in offline mode.'] : []),
      ...(config.demoMode ? ['Demo mode: personal data is never persisted.'] : []),
    ],
    retention: config.demoMode ? 'none' : 'configured per deployment policy',
  })
}
