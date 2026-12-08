import { aiStatus } from '@/lib/ai'
import { runtimeConfig } from '@/lib/env'
import { jsonOk } from '@/lib/http'
import { visionStatus } from '@/lib/services/vision'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * What this deployment can actually do, in the words the UI shows.
 *
 * Deliberately coarse: no model ids, no vendor names, no regions, no key hints.
 * It exists so the interface can say "the visual review did not run on this
 * deployment" instead of implying it did.
 */
export async function GET() {
  const config = runtimeConfig()
  return jsonOk({
    ok: true,
    screening: true,
    fileForensics: true,
    visionOcr: visionStatus() === 'ready',
    assistModel: aiStatus() === 'ready',
    socialSignIn: config.socialSignIn,
    providers: config.socialProviders,
    accounts: config.databaseConfigured && !config.sessionSecretEphemeral,
    mode: config.mode,
    /** A single sentence a UI can render without further logic. */
    summary:
      aiStatus() === 'ready'
        ? 'File forensics, on-node checks and the visual review stage are all running.'
        : 'File forensics and on-node checks are running. The visual review stage is not configured here, and every result says so.',
  })
}
