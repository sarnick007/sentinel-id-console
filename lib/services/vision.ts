import { z } from 'zod'

/**
 * Google Cloud Vision OCR adapter.
 *
 * Why this exists next to the on-node Tesseract engine: scanned Indian
 * documents are usually photographed at an angle, in poor light, with a
 * watermark over the text. Tesseract is excellent on flat scans and weak on
 * that input, and *every* downstream check depends on the text being right.
 *
 * Design rules:
 *  - It is optional. No credential means the on-node engine is used and the
 *    result says so; nothing pretends Vision ran.
 *  - It is time-boxed. A slow region must not hold an officer's screen.
 *  - It returns normalised text with a source tag, never raw provider JSON.
 *  - It degrades to `null` on every failure path, so the caller keeps the
 *    Tesseract result instead of losing the whole screening.
 *
 * The endpoint is called over REST rather than through a client library: one
 * fetch, no extra dependency, and the request shape is auditable in review.
 */

const VISION_ENDPOINT = 'https://vision.googleapis.com/v1/images:annotate'

/**
 * The subset of the Vision response the console uses. `safeParse` keeps a
 * surprising payload from throwing inside a request handler.
 */
const visionResponseSchema = z.object({
  responses: z
    .array(
      z
        .object({
          fullTextAnnotation: z.object({ text: z.string() }).optional(),
          textAnnotations: z.array(z.object({ description: z.string() })).optional(),
          error: z.object({ code: z.number(), message: z.string().optional() }).optional(),
        })
        .optional(),
    )
    .optional(),
})

export type VisionOcrOutcome = {
  text: string
  /** Confidence is not returned per-word by Vision TEXT_DETECTION, so it is null. */
  confidence: number | null
  source: 'google-vision'
  latencyMs: number
}

export function visionConfigured() {
  return Boolean((process.env.GOOGLE_VISION_API_KEY || process.env.GOOGLE_API_KEY || '').trim())
}

/**
 * Detect whether the deployment can legally/technically use Vision at all, so
 * `/api/health` can tell the truth instead of quietly falling back.
 */
export function visionStatus(): 'ready' | 'unconfigured' {
  return visionConfigured() ? 'ready' : 'unconfigured'
}

/**
 * Extract text from a document image.
 *
 * Returns `null` when Vision is not configured, when the call fails, or when
 * Vision returns an empty read — in all three cases the caller should keep the
 * on-node OCR result. Returning partial garbage is worse than returning nothing,
 * because the deterministic checks would then "pass" on invented text.
 */
export async function extractTextWithVision(
  bytes: Buffer,
  mediaType: string,
  options: { timeoutMs?: number } = {},
): Promise<VisionOcrOutcome | null> {
  const apiKey = (process.env.GOOGLE_VISION_API_KEY || process.env.GOOGLE_API_KEY || '').trim()
  if (!apiKey) return null
  // Vision accepts JPEG/PNG/GIF/TIFF/WebP/BMP in the inline request; PDFs need the
  // async batch API, so a PDF is left to the model's page reading.
  if (!/^image\/(jpeg|png|webp)$/.test(mediaType)) return null
  if (bytes.length > 8 * 1024 * 1024) return null

  const started = Date.now()
  try {
    const response = await fetch(`${VISION_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            image: { content: bytes.toString('base64') },
            features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
            // Indian identity documents carry English plus one or more Indian
            // scripts; asking for automatic script detection avoids a wrong hint.
            imageContext: { languageHints: ['en', 'hi', 'mr', 'ta', 'te', 'bn', 'gu', 'kn', 'ml', 'pa'] },
          },
        ],
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 9_000),
    })
    if (!response.ok) return null

    const parsed = visionResponseSchema.safeParse(await response.json())
    if (!parsed.success) return null
    const first = parsed.data.responses?.[0]
    if (!first || first.error) return null

    const text = (first.fullTextAnnotation?.text || first.textAnnotations?.[0]?.description || '')
      .replace(/\r/g, '')
      .replace(/[ \t]+$/gm, '')
      .trim()
    if (text.length < 20) return null

    return { text: text.slice(0, 6_000), confidence: null, source: 'google-vision', latencyMs: Date.now() - started }
  } catch {
    // Network, timeout, malformed JSON: the caller falls back, and the officer
    // still sees a screening. Never rethrow into the request path.
    return null
  }
}
