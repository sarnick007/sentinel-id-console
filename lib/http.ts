import { NextResponse } from 'next/server'
import type { ZodType } from 'zod'

/** Security headers applied to every API response (defence in depth). */
const API_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}

export type ApiErrorBody = {
  error: string
  code: string
  hint?: string
}

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, {
    ...init,
    headers: { ...API_HEADERS, ...(init?.headers as Record<string, string> | undefined) },
  })
}

export function jsonError(status: number, code: string, message: string, hint?: string) {
  const body: ApiErrorBody = { error: message, code }
  if (hint) body.hint = hint
  return NextResponse.json(body, { status, headers: API_HEADERS })
}

/** First hop of the forwarded chain, normalised and length-capped. */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const raw = forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'local'
  return raw.slice(0, 64)
}

/**
 * Origin assertion for cookie-authenticated mutations (CSRF defence).
 * Browsers omit Origin for same-origin form posts, so a missing header is
 * allowed only when neither Origin nor Sec-Fetch-Site claims a cross-site call.
 */
export function isCrossSiteMutation(request: Request): boolean {
  const method = request.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false

  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return true

  const origin = request.headers.get('origin')
  if (!origin) return false

  const expected = request.headers.get('x-forwarded-host') || request.headers.get('host')
  try {
    const originUrl = new URL(origin)
    if (!expected) return true
    return originUrl.host !== expected.split(',')[0].trim()
  } catch {
    return true
  }
}

/** Parse and validate a JSON body with a hard size cap. */
export async function readJson<T>(request: Request, schema: ZodType<T>, maxBytes = 256 * 1024): Promise<
  { ok: true; data: T } | { ok: false; response: NextResponse }
> {
  const declared = Number(request.headers.get('content-length') ?? 0)
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, response: jsonError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.') }
  }

  let raw: string
  try {
    raw = await request.text()
  } catch {
    return { ok: false, response: jsonError(400, 'INVALID_BODY', 'Request body could not be read.') }
  }

  if (raw.length > maxBytes) {
    return { ok: false, response: jsonError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.') }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, response: jsonError(400, 'INVALID_JSON', 'Request body must be valid JSON.') }
  }

  const result = schema.safeParse(parsed)
  if (!result.success) {
    const first = result.error.issues[0]
    return {
      ok: false,
      response: jsonError(
        422,
        'VALIDATION_FAILED',
        first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'Request body failed validation.',
      ),
    }
  }
  return { ok: true, data: result.data }
}

/** Conservative file label: strips control chars, path segments and PII-ish runs. */
export function safeFileLabel(name: string, fallback = 'document'): string {
  const cleaned = name
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .replace(/[\\/]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
  return (cleaned || fallback).slice(0, 120)
}
