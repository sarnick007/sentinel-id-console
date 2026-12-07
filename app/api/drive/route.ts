import { getToken, startAuthorization, UserAuthorizationRequiredError } from '@vercel/connect'
import { getSession } from '@/lib/session'
import { jsonError, jsonOk } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CONNECTOR_UID = 'google/officer-google-drive'
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly'

/**
 * The callback origin is derived from server-side configuration only. Trusting
 * host / x-forwarded-host would let a crafted request redirect the OAuth code
 * to an attacker-controlled origin.
 */
function resolveOrigin(request: Request): string | null {
  const configured =
    process.env.SENTINEL_PUBLIC_URL ||
    process.env.BETTER_AUTH_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '')
  if (configured) {
    try {
      return new URL(configured).origin
    } catch {
      /* fall through */
    }
  }
  // Last resort: the request URL as reconstructed by the platform, never a header.
  try {
    return new URL(request.url).origin
  } catch {
    return null
  }
}

export async function GET(request: Request) {
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to import from Google Drive.')
  if (session.mode === 'demo') {
    return jsonError(403, 'DEMO_SESSION', 'Google Drive import requires a real officer account, not a demo session.')
  }

  const origin = resolveOrigin(request)
  if (!origin) return jsonError(500, 'ORIGIN_UNRESOLVED', 'Server origin could not be resolved for the OAuth callback.')

  try {
    const subject = { type: 'user' as const, id: session.id }
    let token: string
    try {
      token = await getToken(CONNECTOR_UID, { subject, scopes: [DRIVE_SCOPE] })
    } catch (error) {
      if (!(error instanceof UserAuthorizationRequiredError)) throw error
      const authorization = await startAuthorization(
        CONNECTOR_UID,
        { subject, scopes: [DRIVE_SCOPE] },
        { callbackUrl: `${origin}/api/drive/callback` },
      )
      return jsonOk({ authorizationUrl: authorization.url, reason: 'authorization-required' }, { status: 401 })
    }

    const params = new URLSearchParams({
      q: "trashed = false and (mimeType = 'application/pdf' or mimeType contains 'image/')",
      pageSize: '30',
      orderBy: 'modifiedTime desc',
      spaces: 'drive',
      corpora: 'user',
      fields: 'files(id,name,mimeType,size,modifiedTime)',
    })
    const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store',
    })
    if (!response.ok) {
      console.error('[drive] files.list failed', response.status)
      return jsonError(response.status === 401 ? 401 : 502, 'DRIVE_UNAVAILABLE', 'Google Drive could not be read.', 'Re-authorise the Drive connector and retry.')
    }

    const payload = (await response.json()) as { files?: Array<{ id?: string; name?: string; mimeType?: string; size?: string; modifiedTime?: string }> }
    const files = (payload.files ?? [])
      .filter((item): item is { id: string; name: string; mimeType: string; size?: string; modifiedTime?: string } =>
        Boolean(item.id && item.name && item.mimeType),
      )
      .map((item) => ({
        id: item.id,
        name: item.name.slice(0, 120),
        mimeType: item.mimeType,
        size: item.size,
        modifiedTime: item.modifiedTime,
      }))
    return jsonOk({ files })
  } catch (error) {
    console.error('[drive] unavailable', error instanceof Error ? error.message : error)
    return jsonError(502, 'DRIVE_UNAVAILABLE', 'Google Drive is unavailable.')
  }
}
