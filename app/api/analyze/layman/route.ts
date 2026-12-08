import { publicScreening } from '@/app/api/analyze/route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * Public document checker.
 *
 * Same evidence engine and the same forgery analysis as the officer console —
 * deliberately not a weaker "demo" version, because a citizen checking their own
 * document deserves the real answer. It differs in three ways: no account is
 * required, the per-IP rate limit is tighter (8/min), and no case is written to
 * anyone's queue.
 */
export async function POST(request: Request) {
  return publicScreening(request)
}
