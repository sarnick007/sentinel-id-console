import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * OAuth return leg. The redirect target is never taken from the query string or
 * Host header; it comes from server configuration, so this cannot become an
 * open redirect.
 */
function baseUrl(request: Request) {
  const configured = process.env.SENTINEL_PUBLIC_URL || process.env.BETTER_AUTH_URL
  if (configured) {
    try {
      return new URL(configured).origin
    } catch {
      /* ignore malformed configuration */
    }
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return new URL(request.url).origin
}

export async function GET(request: Request) {
  const session = await getSession()
  const base = baseUrl(request)
  if (!session) return NextResponse.redirect(`${base}/sign-in?drive=session-expired`, 303)
  return NextResponse.redirect(`${base}/?drive=connected`, 303)
}
