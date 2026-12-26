import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import en from '../../i18n/locales/en.json'
import sr from '../../i18n/locales/sr.json'
import { errorKey } from './errorKey'

describe('errorKey', () => {
  it('reads the reason a route gave', () => {
    expect(errorKey({ status: 409, data: { data: { reason: 'lastAdmin' } } })).toBe(
      'errors.lastAdmin',
    )
  })
  it('reads a code before a status', () => {
    expect(errorKey({ code: 'INVALID_PASSWORD', status: 400 })).toBe('errors.wrongPassword')
    expect(errorKey({ code: '23505', message: 'duplicate key' })).toBe('errors.duplicate')
    expect(errorKey({ code: 'over_email_send_rate_limit', status: 429 })).toBe('errors.tooMany')
  })
  it('reads the status, and a request that never arrived', () => {
    expect(errorKey({ statusCode: 401 })).toBe('errors.signedOut')
    expect(errorKey({ response: { status: 403 } })).toBe('errors.forbidden')
    expect(errorKey(new TypeError('Failed to fetch'))).toBe('errors.offline')
    expect(errorKey({ message: '[GET] "/api/notes": <no response> fetch failed' })).toBe(
      'errors.offline',
    )
  })
  it('keeps the page’s own sentence for anything else', () => {
    expect(errorKey(new Error('boom'))).toBe('common.saveError')
    expect(errorKey(undefined, 'account.avatarError')).toBe('account.avatarError')
    // a status with no sentence of its own, and a name every object has
    expect(errorKey({ status: 500, code: 'constructor' })).toBe('common.saveError')
  })
})

describe('the sentences', () => {
  const root = join(import.meta.dirname, '../..')
  const source = (path: string) => readFileSync(join(root, path), 'utf8')
  const inRoutes = globSync('{server,layers/*/server,sets/*/layer/server}/**/*.ts', { cwd: root })
    .filter((file) => !file.endsWith('.test.ts'))
    .flatMap((file) =>
      [...source(file).matchAll(/(?:refuse\(|reason: )'(\w+)'/g)].map((m) => `errors.${m[1]}`),
    )
  const inHere = [...source('app/utils/errorKey.ts').matchAll(/'(errors\.\w+)'/g)].map((m) => m[1]!)

  it('exist in both languages, for every code and every reason a route gives', () => {
    expect(inHere.length).toBeGreaterThan(5)
    const keys = [...inHere, ...inRoutes]
    expect(keys.filter((key) => !(key in en) || !(key in sr))).toEqual([])
  })
})
