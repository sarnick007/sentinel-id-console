import { generateText, Output } from 'ai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { z } from 'zod'
import { runtimeConfig } from '@/lib/env'

/**
 * Provider-agnostic Gemini layer.
 *
 * Order of preference:
 *  1. Google Generative AI API key (`GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY`)
 *     — direct, best for self-hosting and a hackathon deployment.
 *  2. Vercel AI Gateway (`AI_GATEWAY_API_KEY`) — the same Gemini models via a
 *     single egress endpoint.
 *
 * If neither is configured the caller transparently falls back to the local
 * deterministic engine, so the console never fabricates a model verdict.
 */

export type AiStatus = 'ready' | 'unconfigured'

export type ModelAttempt = { model: string; provider: 'google' | 'gateway' }

const config = runtimeConfig()

/**
 * Google model ids are served as `google/gemini-…` by the AI Gateway but the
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

/** Ordered model attempts, strongest first. */
export function modelAttempts(): ModelAttempt[] {
  const attempts: ModelAttempt[] = []
  if (googleProvider()) {
    attempts.push({ model: config.primaryModel, provider: 'google' })
    attempts.push({ model: config.fallbackModel, provider: 'google' })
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
      console.warn(`[ai] attempt failed (${attempt.provider}/${attempt.model})`, error instanceof Error ? error.message : error)
    }
  }

  console.error('[ai] all model attempts failed', lastError instanceof Error ? lastError.message : lastError)
  return null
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
