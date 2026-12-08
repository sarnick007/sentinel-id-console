import { Pool } from 'pg'

/**
 * Single lazily-created pool shared by every route. Creating a pool per import
 * (the previous behaviour) multiplied database connections under load.
 */
let poolInstance: Pool | null = null
let unavailable = false

export function pool(): Pool {
  if (unavailable) throw new Error('Database not configured')
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    unavailable = true
    throw new Error('Database not configured')
  }
  if (!poolInstance) {
    poolInstance = new Pool({
      connectionString,
      max: Number(process.env.PGPOOL_MAX ?? 5),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
      statement_timeout: 12_000,
      allowExitOnIdle: true,
    })
    poolInstance.on('error', (error) => {
      console.error('[db] idle client error', error.message)
    })
  }
  return poolInstance
}

export async function databaseHealthy(): Promise<boolean> {
  if (!process.env.DATABASE_URL) return false
  try {
    await pool().query('select 1')
    return true
  } catch {
    return false
  }
}
