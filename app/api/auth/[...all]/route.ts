import { toNextJsHandler } from 'better-auth/next-js'
import { getAuth } from '@/lib/auth'
import { jsonError } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UNCONFIGURED = () =>
  jsonError(
    503,
    'AUTH_NOT_CONFIGURED',
    'Account authentication is not configured on this deployment.',
    'Use the guided demo entry or configure DATABASE_URL and SENTINEL_SESSION_SECRET.',
  )

/**
 * A configured deployment can still fail if Postgres is unreachable (wrong host,
 * paused Neon project, missing IP allow-list entry, rotated password). Better Auth
 * rethrows that as an unhandled 500 with an empty body, which tells the operator
 * nothing. Translate it into the same actionable envelope used elsewhere so the
 * sign-in page can show a message instead of a blank screen.
 */
async function handle(method: 'GET' | 'POST', request: Request) {
  const auth = getAuth()
  if (!auth) return UNCONFIGURED()
  try {
    return await toNextJsHandler(auth)[method](request)
  } catch (error) {
    const code = (error as { code?: string })?.code
    if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'ETIMEDOUT' || code === '28P01' || code === '3D000') {
      console.error(JSON.stringify({ event: 'auth.database_unreachable', code }))
      return jsonError(
        503,
        'DATABASE_UNREACHABLE',
        'The account database could not be reached, so sign-in is temporarily unavailable.',
        'Check the database host and password in the deployment settings, confirm the project is running, then redeploy. GET /api/doctor reports which variable is at fault.',
      )
    }
    throw error
  }
}

export async function GET(request: Request) {
  return handle('GET', request)
}

export async function POST(request: Request) {
  return handle('POST', request)
}
