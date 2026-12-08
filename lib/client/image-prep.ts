/**
 * Client-side image preparation.
 *
 * Why this is worth the code: a modern phone delivers a 4–12 MB JPEG. The
 * screening pipeline only needs roughly 2000px on the long edge to read a
 * document, and every extra megabyte is upload time an officer waits through and
 * (when a model is configured) tokens the deployment pays for. Downscaling in
 * the browser before the request is the single cheapest latency win available.
 *
 * Deliberately conservative:
 *  - PDFs are passed through untouched (re-encoding a PDF in the browser is a
 *    lossy, risky rewrite of an evidence file).
 *  - If anything fails, or the result is not actually smaller, the original file
 *    is returned. A failed optimisation must never cost the user their upload.
 *  - HEIC and other formats the canvas cannot decode fall through unchanged.
 */

export type PreparedFile = {
  file: File
  /** True when the bytes were re-encoded on this device. */
  optimised: boolean
  originalBytes: number
  bytes: number
  note?: string
}

const MAX_EDGE = 2000
const QUALITY = 0.86
/** Below this, re-encoding saves nothing worth the risk. */
const SKIP_UNDER_BYTES = 400 * 1024

export async function prepareImageForUpload(file: File): Promise<PreparedFile> {
  const passthrough: PreparedFile = { file, optimised: false, originalBytes: file.size, bytes: file.size }
  if (typeof window === 'undefined') return passthrough
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return passthrough
  if (file.size <= SKIP_UNDER_BYTES) return passthrough

  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    if (scale < 1 || file.size > 1.5 * 1024 * 1024) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) return passthrough
      context.imageSmoothingQuality = 'high'
      context.drawImage(bitmap, 0, 0, width, height)
      bitmap.close?.()

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
      if (!blob || blob.size === 0 || blob.size >= file.size) return passthrough

      const optimised = new File([blob], file.name.replace(/\.(png|webp)$/i, '.jpg'), { type: 'image/jpeg' })
      return {
        file: optimised,
        optimised: true,
        originalBytes: file.size,
        bytes: blob.size,
        note: `Resized to ${width}×${height} on this device before sending.`,
      }
    }
    bitmap.close?.()
    return passthrough
  } catch {
    // No canvas, no createImageBitmap, or an undecodable format: send the original.
    return passthrough
  }
}
