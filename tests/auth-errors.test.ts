import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The sign-in handler must never answer an unhandled 500 with an empty body. A
 * deployment whose Postgres is unreachable is the single most common post-setup
 * failure, and it has to produce a message the operator can act on.
 *
 * `getAuth` is stubbed so this test exercises the error translation, not the
 * database: one configured instance that throws a driver error, and the
 * unconfigured case.
 */
const fakeAuth = { $context: {} } as never
const handler = { GET: vi.fn(), POST: vi.fn() }

vi.mock('@/lib/auth', () => ({
  getAuth: () => (globalThis as { __authOn?: boolean }).__authOn ? fakeAuth : null,
}))

vi.mock('better-auth/next-js', () => ({
  toNextJsHandler: () => handler,
}))

type RouteModule = typeof import('@/app/api/auth/[...all]/route')
let route: RouteModule | undefined

/** Loaded lazily so the file needs no top-level await (the tsconfig target forbids it). */
async function load(): Promise<RouteModule> {
  route ??= await import('@/app/api/auth/[...all]/route')
  return route
}

function setAuth(on: boolean) {
  ;(globalThis as { __authOn?: boolean }).__authOn = on
}

async function body(response: Response) {
  return (await response.json()) as { error: string; code: string; hint: string }
}

describe('an unconfigured deployment refuses clearly', () => {
  it('answers 503 AUTH_NOT_CONFIGURED instead of throwing', async () => {
    setAuth(false)
    const response = await (await load()).GET(new Request('http://localhost/api/auth/session'))
    expect(response.status).toBe(503)
    const payload = await body(response)
    expect(payload.code).toBe('AUTH_NOT_CONFIGURED')
    expect(payload.hint).toContain('DATABASE_URL')
  })
})

describe('an unreachable database is explained, not swallowed', () => {
  const driverCodes = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '28P01', '3D000']

  // The handler logs each translation on purpose; keep the test output readable.
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  for (const code of driverCodes) {
    it(`translates ${code} into 503 DATABASE_UNREACHABLE`, async () => {
      setAuth(true)
      handler.GET.mockRejectedValueOnce(Object.assign(new Error(`connect failed (${code})`), { code }))
      const response = await (await load()).GET(new Request('http://localhost/api/auth/session'))
      expect(response.status).toBe(503)
      const payload = await body(response)
      expect(payload.code).toBe('DATABASE_UNREACHABLE')
      // Actionable, and without leaking the connection string or driver text.
      expect(payload.hint).toMatch(/redeploy|variable/i)
      expect(JSON.stringify(payload)).not.toContain('connect failed')
    })
  }

  it('covers POST as well as GET', async () => {
    setAuth(true)
    handler.POST.mockRejectedValueOnce(Object.assign(new Error('no route'), { code: 'ECONNREFUSED' }))
    const response = await (await load()).POST(new Request('http://localhost/api/auth/sign-in/email', { method: 'POST' }))
    expect(response.status).toBe(503)
    expect((await body(response)).code).toBe('DATABASE_UNREACHABLE')
  })

  it('rethrows anything it does not recognise rather than mislabelling it', async () => {
    setAuth(true)
    handler.GET.mockRejectedValueOnce(new Error('a bug in better-auth'))
    await expect((await load()).GET(new Request('http://localhost/api/auth/session'))).rejects.toThrow('a bug in better-auth')
  })

  it('passes a successful response straight through', async () => {
    setAuth(true)
    handler.GET.mockResolvedValueOnce(Response.json({ session: null }))
    const response = await (await load()).GET(new Request('http://localhost/api/auth/session'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ session: null })
  })
})

describe('the log line is structured and carries no secret', () => {
  it('records an event name and the driver code only', async () => {
    setAuth(true)
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    handler.GET.mockRejectedValueOnce(Object.assign(new Error('password authentication failed'), { code: '28P01' }))
    await (await load()).GET(new Request('http://localhost/api/auth/session'))
    expect(spy).toHaveBeenCalledOnce()
    const logged = String(spy.mock.calls[0][0])
    expect(JSON.parse(logged)).toEqual({ event: 'auth.database_unreachable', code: '28P01' })
    expect(logged).not.toMatch(/postgresql:\/\//)
    spy.mockRestore()
  })
})
