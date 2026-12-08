import { generateText, Output } from 'ai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { z } from 'zod'
import { runtimeConfig } from '@/lib/env'

/**
 * Provider-agnostic assist-model layer.
 *
 * Order of preference:
 *  1. Direct provider API key (`GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY`)
 *     — direct, best for self-hosting and a hackathon deployment.
 *  2. AI Gateway (`AI_GATEWAY_API_KEY`) — the same models via a
 *     single egress endpoint.
 *
 * If neither is configured the caller transparently falls back to the local
 * deterministic engine, so the console never fabricates a model verdict.
 */

export type AiStatus = 'ready' | 'unconfigured'

export type ModelAttempt = { model: string; provider: 'google' | 'gateway' }

const config = runtimeConfig()

/**
 * Provider-prefixed ids are served as `google/…` by the AI Gateway but the
 * direct SDK expects the bare id, so the prefix is stripped here.
 */
const googleModelId = (model: string) => model.replace(/^google\//, '')

function googleProvider() {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY
  if (!apiKey) return null
  return createGoogleGenerativeAI({ apiKey })
}

const vercelGatewayKey = () =>
  process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || undefined

/**
 * Ordered model attempts, strongest first. The list is de-duplicated so a
 * deprecated or renamed model only costs one failed attempt, and extra ids can
 * be supplied via SENTINEL_MODEL_FALLBACKS without a redeploy of this file.
 */
export function modelAttempts(): ModelAttempt[] {
  const attempts: ModelAttempt[] = []
  if (googleProvider()) {
    for (const model of [config.primaryModel, config.fallbackModel, ...config.extraModels]) {
      if (!attempts.some((attempt) => attempt.model === model && attempt.provider === 'google')) {
        attempts.push({ model, provider: 'google' })
      }
    }
  }
  if (vercelGatewayKey()) {
    attempts.push({ model: config.primaryModel, provider: 'gateway' })
  }
  return attempts
}

export function aiStatus(): AiStatus {
  return modelAttempts().length > 0 ? 'ready' : 'unconfigured'
}

/**
 * Run a structured generation across the configured models until one succeeds.
 * Each attempt is time-boxed so a slow provider cannot stall the request.
 */
export async function generateStructured<S extends z.ZodType>(options: {
  schema: S
  system: string
  prompt: string
  file?: { data: Buffer; mediaType: string }
  timeoutMs?: number
}): Promise<{ object: z.infer<S>; model: string; provider: ModelAttempt['provider']; latencyMs: number } | null> {
  const attempts = modelAttempts()
  if (attempts.length === 0) return null

  const timeoutMs = options.timeoutMs ?? 22_000
  const google = googleProvider()
  const gatewayAvailable = Boolean(vercelGatewayKey())
  let lastError: unknown = null

  for (const attempt of attempts) {
    // The AI Gateway path needs its own credential; `gateway()` throws later.
    if (attempt.provider === 'gateway' && !gatewayAvailable) continue
    const started = Date.now()
    try {
      const model = attempt.provider === 'google' && google ? google(googleModelId(attempt.model)) : attempt.model
      const content = options.file
        ? [
            { type: 'text' as const, text: options.prompt },
            { type: 'file' as const, data: options.file.data, mediaType: options.file.mediaType },
          ]
        : [{ type: 'text' as const, text: options.prompt }]

      // AI SDK v7: structured output via generateText + Output.object.
      const { output } = await generateText({
        model: model as never,
        output: Output.object({ schema: options.schema }),
        temperature: 0,
        system: options.system,
        messages: [{ role: 'user', content }],
        abortSignal: AbortSignal.timeout(timeoutMs),
        maxRetries: 0,
      })
      if (!output) throw new Error('Model returned no structured output')
      return { object: output as z.infer<S>, model: attempt.model, provider: attempt.provider, latencyMs: Date.now() - started }
    } catch (error) {
      lastError = error
      const message = error instanceof Error ? error.message : String(error)
      const signal = classifyModelFailure(message)
      console.warn(`[ai] attempt failed (${attempt.provider}/${attempt.model}) [${signal}]: ${message.slice(0, 240)}`)
      // A bad key or an unavailable region never recovers by trying the next
      // model; stop early so the officer is not left waiting.
      if (signal === 'auth' || signal === 'region') break
    }
  }

  const reason = lastError instanceof Error ? lastError.message : String(lastError ?? 'unknown error')
  console.error('[ai] all model attempts failed', reason.slice(0, 300))
  lastFailureReason = actionableReason(reason)
  lastFailureAt = Date.now()
  return null
}

export type ModelFailureSignal = 'auth' | 'region' | 'quota' | 'model-unavailable' | 'network' | 'timeout' | 'unknown'

/** Classify a provider error into something an operator can act on. */
export function classifyModelFailure(message: string): ModelFailureSignal {
  if (/API key not valid|API_KEY_INVALID|invalid api key|unauthenticated|401/i.test(message)) return 'auth'
  // Check location *before* the generic "not supported" model rule below, or a
  // geography error is misreported as a missing model and the operator is told to
  // change SENTINEL_MODEL instead of moving the deployment.
  if (/not supported in your country|unsupported region|region not supported|location is not supported|FAILED_PRECONDITION.*location/i.test(message)) return 'region'
  if (/quota|RESOURCE_EXHAUSTED|429|rate limit/i.test(message)) return 'quota'
  if (/no longer available|not found|404|is not supported|model.*does not exist/i.test(message)) return 'model-unavailable'
  if (/cannot connect|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|socket disconnected|network|fetch failed|certificate/i.test(message)) return 'network'
  if (/timeout|timed out|abort/i.test(message)) return 'timeout'
  return 'unknown'
}

function actionableReason(message: string): string {
  switch (classifyModelFailure(message)) {
    case 'auth':
      return 'The assist model rejected the API key (invalid or revoked). Update GOOGLE_GENERATIVE_AI_API_KEY on this deployment.'
    case 'region':
      return 'The assist model is not available from this deployment region. Move the deployment or use a supported region.'
    case 'quota':
      return 'Assist-model rate limit or free-tier quota exhausted. Wait for the reset window or raise the quota.'
    case 'model-unavailable':
      return 'The configured model is unavailable for this key. Set SENTINEL_MODEL to a model your project can use (see /api/health).'
    case 'network':
      return 'This environment cannot reach the model provider (no outbound network egress). Allow that host, or run the console in offline/demo mode.'
    case 'timeout':
      return 'The assist model did not answer within the response budget. Deterministic evidence is shown instead.'
    default:
      return 'Assist-model analysis failed. Deterministic evidence is shown instead.'
  }
}

/** Last actionable failure, surfaced in the UI/health endpoint (never secrets). */
let lastFailureReason: string | undefined
let lastFailureAt: number | undefined

export function aiDiagnostics() {
  return {
    attempts: modelAttempts().map((attempt) => `${attempt.provider}:${attempt.model}`),
    lastFailureReason,
    lastFailureAt: lastFailureAt ? new Date(lastFailureAt).toISOString() : undefined,
  }
}

export async function generateTextSafe(options: {
  system: string
  prompt: string
  timeoutMs?: number
  maxOutputTokens?: number
}): Promise<{ text: string; model: string; provider: ModelAttempt['provider']; latencyMs: number } | null> {
  const attempts = modelAttempts()
  if (attempts.length === 0) return null
  const google = googleProvider()

  for (const attempt of attempts) {
    if (attempt.provider === 'gateway' && !vercelGatewayKey()) continue
    const started = Date.now()
    try {
      const model = attempt.provider === 'google' && google ? google(googleModelId(attempt.model)) : attempt.model
      const { text } = await generateText({
        model: model as never,
        system: options.system,
        prompt: options.prompt,
        temperature: 0.2,
        maxOutputTokens: options.maxOutputTokens ?? 700,
        abortSignal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
        maxRetries: 0,
      })
      if (!text.trim()) continue
      return { text: text.trim(), model: attempt.model, provider: attempt.provider, latencyMs: Date.now() - started }
    } catch (error) {
      console.warn(`[ai] text attempt failed (${attempt.provider}/${attempt.model})`, error instanceof Error ? error.message : error)
    }
  }
  return null
}
