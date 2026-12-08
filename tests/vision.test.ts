import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractTextWithVision, visionStatus } from '@/lib/services/vision'
import { jpeg } from './helpers/fixtures'

/**
 * The Cloud Vision adapter sits on the failure path of every screening, so its
 * contract is: return better text, or return null and get out of the way. It must
 * never throw into a request handler and never turn a provider error into a
 * security-relevant verdict.
 */

const originalFetch = globalThis.fetch

function stubFetch(handler: (url: string, init?: RequestInit) => Promise<unknown>) {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    (await handler(String(input), init)) as Response,
  ) as unknown as typeof fetch
}

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

const detection = (text: string) => ({ responses: [{ fullTextAnnotation: { text } }] })

beforeEach(() => {
  delete process.env.GOOGLE_VISION_API_KEY
  delete process.env.GOOGLE_API_KEY
})

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('configuration', () => {
  it('is unconfigured with no key', () => {
    expect(visionStatus()).toBe('unconfigured')
  })

  it('is ready with either supported key name', () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    expect(visionStatus()).toBe('ready')
    delete process.env.GOOGLE_VISION_API_KEY
    process.env.GOOGLE_API_KEY = 'test-key'
    expect(visionStatus()).toBe('ready')
  })
})

describe('happy path', () => {
  it('returns normalised text from DOCUMENT_TEXT_DETECTION', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    stubFetch(async (url, init) => {
      expect(url).toContain('images:annotate')
      expect(url).toContain('key=test-key')
      const body = JSON.parse(String(init?.body))
      expect(body.requests[0].features[0].type).toBe('DOCUMENT_TEXT_DETECTION')
      // Indian documents carry multiple scripts; the hint list must include them.
      expect(body.requests[0].imageContext.languageHints).toContain('hi')
      return jsonResponse(detection('GOVERNMENT OF INDIA\nAADHAAR 2345 6789 0125\n'))
    })

    const result = await extractTextWithVision(jpeg(), 'image/jpeg')
    expect(result?.text).toContain('GOVERNMENT OF INDIA')
    expect(result?.source).toBe('google-vision')
    expect(result?.latencyMs).toBeGreaterThanOrEqual(0)
  })
})

describe('every failure path returns null (never throws)', () => {
  it('does nothing without a key', async () => {
    stubFetch(async () => {
      throw new Error('should not be called')
    })
    expect(await extractTextWithVision(jpeg(), 'image/jpeg')).toBeNull()
  })

  it('skips PDFs, which need the async batch API', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    expect(await extractTextWithVision(Buffer.from('%PDF-1.7'), 'application/pdf')).toBeNull()
  })

  it('skips oversized images rather than blowing the inline limit', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    expect(await extractTextWithVision(Buffer.alloc(9 * 1024 * 1024), 'image/jpeg')).toBeNull()
  })

  it('returns null on HTTP failure', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    stubFetch(async () => jsonResponse({ error: { code: 403 } }, 403))
    expect(await extractTextWithVision(jpeg(), 'image/jpeg')).toBeNull()
  })

  it('returns null when the provider reports a per-image error', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    stubFetch(async () => jsonResponse({ responses: [{ error: { code: 3, message: 'bad image' } }] }))
    expect(await extractTextWithVision(jpeg(), 'image/jpeg')).toBeNull()
  })

  it('returns null on a malformed body instead of throwing', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    stubFetch(async () => new Response('not json', { status: 200 }))
    expect(await extractTextWithVision(jpeg(), 'image/jpeg')).toBeNull()
  })

  it('returns null on a network error or timeout', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    stubFetch(async () => {
      throw new DOMException('The operation timed out.', 'AbortError')
    })
    expect(await extractTextWithVision(jpeg(), 'image/jpeg')).toBeNull()
  })

  it('ignores an empty read so the caller keeps the on-node result', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    stubFetch(async () => jsonResponse(detection('   ')))
    expect(await extractTextWithVision(jpeg(), 'image/jpeg')).toBeNull()
  })
})

describe('privacy of the request', () => {
  it('sends only the image and the feature, nothing identifying', async () => {
    process.env.GOOGLE_VISION_API_KEY = 'test-key'
    let sent = ''
    stubFetch(async (_url, init) => {
      sent = String(init?.body)
      return jsonResponse(detection('AADHAAR 2345 6789 0125 Government of India'))
    })
    await extractTextWithVision(jpeg(), 'image/jpeg')
    expect(sent).not.toMatch(/@|filename|workspace|user|email/i)
  })
})
