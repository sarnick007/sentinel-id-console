import { toNextJsHandler } from 'better-auth/next-js'
import { getAuth } from '@/lib/auth'
import { jsonError } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = getAuth()
  if (!auth) return jsonError(503, 'AUTH_NOT_CONFIGURED', 'Account authentication is not configured on this deployment.', 'Use the guided demo entry or configure DATABASE_URL and SENTINEL_SESSION_SECRET.')
  return toNextJsHandler(auth).GET(request)
}

export async function POST(request: Request) {
  const auth = getAuth()
  if (!auth) return jsonError(503, 'AUTH_NOT_CONFIGURED', 'Account authentication is not configured on this deployment.', 'Use the guided demo entry or configure DATABASE_URL and SENTINEL_SESSION_SECRET.')
  return toNextJsHandler(auth).POST(request)
}
