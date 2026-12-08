import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The configuration doctor.
 *
 * This endpoint exists because the Vercel dashboard badges *unused* variables as
 * "Needs Attention", which reads like a deployment fault. The doctor must never
 * do the same: a fully working demo deployment has to come back clean, a
 * half-finished configuration has to be named precisely, and a value must never
 * appear in the output.
 */

// The route imports the Postgres pool; stub it so the tests never open a socket.
vi.mock('@/lib/db', () => ({
  pool: () => ({
    query: async () => {
      throw new Error('no database in unit tests')
    },
  }),
}))

const MANAGED = [
  'DATABASE_URL',
  'SENTINEL_SESSION_SECRET',
  'BETTER_AUTH_SECRET',
  'SENTINEL_PUBLIC_URL',
  'GOOGLE_GENERATIVE_AI_API_KEY',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'AI_GATEWAY_API_KEY',
  'VERCEL_OIDC_TOKEN',
  'GOOGLE_VISION_API_KEY',
  'NEON_AUTH_BASE_URL',
  'PGPASSWORD',
  'POSTGRES_PASSWORD',
  'POSTGRES_URL',
]

const SECRET = 'a'.repeat(64)
const DB = 'postgresql://user:pass@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'

function clear() {
  for (const key of MANAGED) delete process.env[key]
}

async function report() {
  const route = await import('@/app/api/doctor/route')
  const response = await route.GET()
  return (await response.json()) as {
    ok: boolean
    mode: string
    headline: string
    findings: Array<{ variable: string; status: string; used: boolean; impact: string; fix?: string }>
    summary: Record<string, number>
  }
}

beforeEach(clear)
afterAll(clear)

describe('a working demo deployment is not a broken deployment', () => {
  it('reports no misconfiguration when nothing is set', async () => {
    const body = await report()
    expect(body.ok).toBe(true)
    expect(body.mode).toBe('demo')
    expect(body.summary.blocking).toBe(0)
    expect(body.headline).toMatch(/No misconfiguration found/)
  })

  it('does not label an unset optional variable as missing', async () => {
    const body = await report()
    const statuses = body.findings.map((finding) => finding.status)
    expect(statuses).not.toContain('missing')
    expect(statuses).not.toContain('invalid')
  })

  it('says what still works when the model is not configured', async () => {
    const body = await report()
    const model = body.findings.find((finding) => finding.variable === 'GOOGLE_GENERATIVE_AI_API_KEY')
    expect(model?.impact).toMatch(/still works|deterministic/i)
  })
})

describe('a half-finished configuration is named precisely', () => {
  it('flags a session secret with no database', async () => {
    process.env.SENTINEL_SESSION_SECRET = SECRET
    const body = await report()
    expect(body.ok).toBe(false)
    const db = body.findings.find((finding) => finding.variable === 'DATABASE_URL')
    expect(db?.status).toBe('invalid')
    expect(db?.fix).toMatch(/DATABASE_URL|remove the session secret/i)
  })

  it('flags a database with no session secret', async () => {
    process.env.DATABASE_URL = DB
    const body = await report()
    const secret = body.findings.find((finding) => finding.variable === 'SENTINEL_SESSION_SECRET')
    expect(secret?.status).toBe('invalid')
    expect(secret?.fix).toMatch(/openssl rand/)
  })

  it('rejects a truncated database URL rather than pretending it is set', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@'
    process.env.SENTINEL_SESSION_SECRET = SECRET
    const body = await report()
    const db = body.findings.find((finding) => finding.variable === 'DATABASE_URL')
    expect(db?.status).toBe('invalid')
    expect(db?.fix).toMatch(/postgresql:\/\//)
  })

  it('rejects a session secret below the 32-byte minimum', async () => {
    process.env.DATABASE_URL = DB
    process.env.SENTINEL_SESSION_SECRET = 'short'
    const body = await report()
    const secret = body.findings.find((finding) => finding.variable === 'SENTINEL_SESSION_SECRET')
    expect(secret?.status).toBe('invalid')
  })

  it('accepts the operational pair', async () => {
    process.env.DATABASE_URL = DB
    process.env.SENTINEL_SESSION_SECRET = SECRET
    const body = await report()
    expect(body.mode).toBe('operational')
    expect(body.ok).toBe(true)
  })
})

describe('unused integration variables are reported as safe to delete', () => {
  it('marks Neon extras as unused, not as errors', async () => {
    process.env.POSTGRES_URL = 'postgres://x'
    process.env.PGPASSWORD = 'pgpass'
    process.env.NEON_AUTH_BASE_URL = 'https://auth.neon.tech'
    const body = await report()
    const unused = body.findings.filter((finding) => finding.status === 'unused')
    expect(unused.map((finding) => finding.variable).sort()).toEqual(['NEON_AUTH_BASE_URL', 'PGPASSWORD', 'POSTGRES_URL'])
    expect(unused.every((finding) => /safe to delete|nothing/i.test(`${finding.impact} ${finding.fix ?? ''}`))).toBe(true)
    expect(body.ok).toBe(true)
  })
})

describe('the report never leaks a value', () => {
  it('never echoes a secret, password or key', async () => {
    process.env.DATABASE_URL = 'postgresql://appuser:sup3rs3cret@ep-x.neon.tech/neondb'
    process.env.SENTINEL_SESSION_SECRET = 'SECRET_MATERIAL_0123456789abcdef0123456789'
    process.env.GOOGLE_CLIENT_ID = 'client-id-value.apps.googleusercontent.com'
    process.env.GOOGLE_CLIENT_SECRET = 'GOCSPX-client-secret-value'
    const serialized = JSON.stringify(await report())
    for (const needle of ['sup3rs3cret', 'SECRET_MATERIAL', 'client-id-value', 'GOCSPX-client-secret-value']) {
      expect(serialized).not.toContain(needle)
    }
  })
})
