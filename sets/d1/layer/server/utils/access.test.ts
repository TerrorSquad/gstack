import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Nothing in the database protects a row here, so every route must ask who is calling.
const api = join(import.meta.dirname, '../api')
/** These answer anyone, or check in their own way. */
const PUBLIC = [
  'auth/[...all].ts', // Better Auth
  'health.get.ts', // says only that the database answers
  'me.get.ts', // the caller's own profile, or nothing
  'two-factor/recover.post.ts', // half signed in: Better Auth checks the code against its own cookie
]

const routes = readdirSync(api, { recursive: true, encoding: 'utf8' }).filter((f) =>
  f.endsWith('.ts'),
)

describe('every route', () => {
  it.each(routes.filter((r) => !PUBLIC.includes(r)))('%s asks who is calling', (route) => {
    expect(readFileSync(join(api, route), 'utf8')).toMatch(/await requireUser\(event\)/)
  })

  it('that is public by name still exists', () => {
    expect(PUBLIC.filter((r) => !routes.includes(r))).toEqual([])
  })
})
