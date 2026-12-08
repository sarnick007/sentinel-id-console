import { randomUUID } from 'node:crypto'
import { jsonError } from '@/lib/http'
import { publicScreening } from '@/app/api/analyze/route'
import { SAMPLE_CASES, sampleBytes } from '@/lib/services/samples'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * `GET /api/analyze/sample` — what the one-click cases are.
 * `POST /api/analyze/sample` — run one through the *same* public pipeline the
 * citizen checker uses, so a sample can never take a shortcut the real flow
 * would not take.
 */

export async function GET() {
  return Response.json({
    samples: SAMPLE_CASES.map((sample) => ({
      id: sample.id,
      label: sample.label,
      labelHi: sample.labelHi,
      expectation: sample.expectation,
      story: sample.story,
      documentType: sample.documentType,
      filename: sample.filename,
    })),
    note: 'Generated in code. No upload, no account, and no real identity document is involved.',
  })
}

export async function POST(request: Request) {
  let id = ''
  try {
    const body = (await request.json()) as { id?: unknown }
    id = typeof body.id === 'string' ? body.id : ''
  } catch {
    return jsonError(400, 'INVALID_BODY', 'Send {"id": "<sample id>"} as JSON.')
  }

  const sample = sampleBytes(id)
  if (!sample) {
    return jsonError(404, 'SAMPLE_NOT_FOUND', 'That sample does not exist.', `Available: ${SAMPLE_CASES.map((entry) => entry.id).join(', ')}`)
  }

  // Rebuild the multipart request the public endpoint expects, then hand it to the
  // exact same handler. This keeps one code path for both entry points.
  const form = new FormData()
  form.append('file', new File([new Uint8Array(sample.bytes)], sample.sample.filename, { type: sample.sample.mediaType }))
  form.append('documentType', sample.sample.documentType)

  // Re-issue the request from *this* origin. The browser's Origin header is not
  // carried over: the CSRF check exists to stop a third-party page from driving the
  // API, and by the time we are here that check has already passed on the outermost
  // request. Forwarding the remote Origin would make an internal call look cross-site.
  const target = new URL('/api/analyze/layman', request.url)
  const forwarded = new Request(target, {
    method: 'POST',
    headers: {
      // The CSRF guard compares the Origin *host* with the Host header, so both must
      // describe this server or the internal call is indistinguishable from a
      // cross-site one.
      origin: target.origin,
      host: target.host,
      'sec-fetch-site': 'same-origin',
      // Each sample run gets its own ephemeral guest workspace. A sample is a
      // demonstration, not a submission: if the workspace persisted, pressing
      // "Genuine capture" twice would correctly report an exact duplicate and make a
      // clean file look suspicious. Uniqueness per run is what makes the sample honest.
      // (Resubmission detection is unaffected for real visitors — see the edge-case
      // suite's duplicate section, which drives it through the public endpoint.)
      'x-forwarded-for': `sample:${sample.sample.id}:${randomUUID()}`,
    },
    body: form,
  })

  const response = await publicScreening(forwarded)
  const payload = await response.json()
  return Response.json(
    { ...payload, sample: { id: sample.sample.id, expectation: sample.sample.expectation, story: sample.sample.story } },
    { status: response.status, headers: { 'Cache-Control': 'no-store, max-age=0' } },
  )
}
