import type { D1Database } from '@cloudflare/workers-types'
import type { H3Event } from 'h3'

/** The database bound as `DB` in wrangler.jsonc. */
export function d1(event: H3Event): D1Database {
  const db = event.context.cloudflare?.env?.DB as D1Database | undefined
  if (!db) throw createError({ statusCode: 500, message: 'no D1 database: see wrangler.jsonc' })
  return db
}
