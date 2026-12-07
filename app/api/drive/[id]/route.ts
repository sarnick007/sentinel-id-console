import { NextResponse } from 'next/server'
import { getToken } from '@vercel/connect'
import { demoCookieOptions, getSession } from '@/lib/session'
import { jsonError } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CONNECTOR_UID = 'google/officer-google-drive'
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly'
const MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024
const DRIVE_ID = /^[A-Za-z0-9_-]{10,200}$/
const ALLOWED_DOWNLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to import from Drive.')

  const { id } = await params
  if (!DRIVE_ID.test(id)) return jsonError(400, 'INVALID_FILE_ID', 'Malformed Drive file identifier.')

  try {
    const token = await getToken(CONNECTOR_UID, { subject: { type: 'user', id: session.id }, scopes: [DRIVE_SCOPE] })
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      redirect: 'error',
    })
    if (!response.ok) return jsonError(502, 'DRIVE_DOWNLOAD_FAILED', 'The selected Drive file could not be downloaded.')

    const declared = Number(response.headers.get('content-length') ?? 0)
    if (Number.isFinite(declared) && declared > MAX_DOWNLOAD_BYTES) {
      return jsonError(413, 'PAYLOAD_TOO_LARGE', 'Drive file exceeds the 10 MB screening limit.')
    }

    const buffer = await response.arrayBuffer()
    if (buffer.byteLength > MAX_DOWNLOAD_BYTES) {
      return jsonError(413, 'PAYLOAD_TOO_LARGE', 'Drive file exceeds the 10 MB screening limit.')
    }

    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim()
    if (!ALLOWED_DOWNLOAD_TYPES.has(contentType)) {
      return jsonError(415, 'UNSUPPORTED_FILE_TYPE', 'Only images and PDFs can be imported from Drive.')
    }

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.byteLength),
        'Cache-Control': 'no-store',
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return jsonError(502, 'DRIVE_UNAVAILABLE', 'Google Drive is unavailable.', 'Re-authorise the Drive connector and retry.')
  }
}

export { demoCookieOptions }
