/**
 * Small fixed-window limiter used for expensive endpoints (model calls, auth).
 * Per-instance by design for the demo; swap for Redis/Upstash in production.
 */

import { sharedState } from '@/lib/store'

type Bucket = { count: number; resetAt: number }

const MAX_BUCKETS = 5000

/** Shared across route bundles so a limiter cannot be bypassed per-route. */
const buckets = () => sharedState().rate as Map<string, Bucket>

export type RateLimitResult = { ok: true; remaining: number } | { ok: false; retryAfterSeconds: number }

export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  const store = buckets()
  if (store.size > MAX_BUCKETS) {
    for (const [candidate, bucket] of store) if (bucket.resetAt <= now) store.delete(candidate)
    if (store.size > MAX_BUCKETS) store.clear()
  }

  const bucket = store.get(key)
  if (!bucket || bucket.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true, remaining: limit - 1 }
  }
  if (bucket.count >= limit) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) }
  }
  bucket.count += 1
  return { ok: true, remaining: limit - bucket.count }
}
