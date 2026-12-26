import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it, vi } from 'vitest'

import { checkedPrefs, SAVE_PREFS } from './prefs'

vi.stubGlobal('createError', (e: { message: string }) => new Error(e.message))

const dir = join(import.meta.dirname, '../../../../migrations')

describe('checkedPrefs', () => {
  it('refuses an unknown key and a value the app would not show', () => {
    expect(() => checkedPrefs({ admin: true })).toThrow(/admin/)
    expect(() => checkedPrefs({ textSize: 300 })).toThrow(/textSize/)
  })
  it('takes a body that is no object as no change', () => {
    expect(checkedPrefs(null)).toEqual({})
    expect(checkedPrefs('dark')).toEqual({})
  })
})

describe('saving preferences', () => {
  // two saves under way at once must both stick, so the database does the merging, not a read before the write
  it('lays each change over what is stored by then', () => {
    const db = new DatabaseSync(':memory:')
    for (const file of readdirSync(dir).toSorted()) db.exec(readFileSync(join(dir, file), 'utf8'))
    db.exec(`insert into user (id, name, email, emailVerified, createdAt, updatedAt, role, uiPrefs)
             values ('u', 'Ada', 'ada@example.com', 0, '', '', 'member', '{"theme":"dark"}')`)
    const save = db.prepare(SAVE_PREFS)
    save.get(JSON.stringify(checkedPrefs({ accent: 'teal' })), 'u')
    const kept = save.get(JSON.stringify(checkedPrefs({ font: 'geist' })), 'u') as {
      uiPrefs: string
    }
    expect(JSON.parse(kept.uiPrefs)).toEqual({ theme: 'dark', accent: 'teal', font: 'geist' })
  })
})
