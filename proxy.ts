import { NextResponse, type NextRequest } from 'next/server'

/**
 * Edge request guard (Next.js 16 "proxy" convention).
 *
 * Responsibilities:
 *  - constant security headers on every response
 *  - cross-site rejection for cookie-authenticated API mutations (CSRF)
 *  - a hard request-size ceiling before bodies are buffered
 *
 * No redirects and no user-controlled origins: the origin allow-list only ever
 * compares against the request's own host plus configured deployment hosts.
 */

const MAX_BODY_BYTES = 12 * 1024 * 1024

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
}

const normalizeHost = (value?: string | null) => value?.split(',')[0]?.trim().toLowerCase() || null

export function proxy(request: NextRequest) {
  const { method } = request
  const isMutation = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS'

  const declaredLength = Number(request.headers.get('content-length') || 0)
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Payload too large', code: 'PAYLOAD_TOO_LARGE' },
      { status: 413, headers: { ...SECURITY_HEADERS, 'Cache-Control': 'no-store' } },
    )
  }

  if (isMutation) {
    const requestHost = normalizeHost(request.headers.get('x-forwarded-host')) ?? normalizeHost(request.headers.get('host'))
    const origin = request.headers.get('origin')
    const fetchSite = request.headers.get('sec-fetch-site')

    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      return forbidden()
    }

    if (origin) {
      let originHost: string | null = null
      try {
        originHost = new URL(origin).host.toLowerCase()
      } catch {
        return forbidden()
      }
      if (!requestHost || originHost !== requestHost) {
        // Allow configured deployment origins (custom domain, OAuth return).
        const configured = [process.env.SENTINEL_PUBLIC_URL, process.env.BETTER_AUTH_URL]
          .filter(Boolean)
          .map((value) => {
            try {
              return new URL(value as string).host.toLowerCase()
            } catch {
              return null
            }
          })
        if (!configured.includes(originHost)) return forbidden()
      }
    }
  }

  const response = NextResponse.next()
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(key, value)
  if (request.nextUrl.pathname.startsWith('/api')) response.headers.set('Cache-Control', 'no-store')
  return response
}

function forbidden() {
  return NextResponse.json(
    { error: 'Cross-site request rejected', code: 'FORBIDDEN_ORIGIN' },
    { status: 403, headers: { ...SECURITY_HEADERS, 'Cache-Control': 'no-store' } },
  )
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png).*)'],
}
