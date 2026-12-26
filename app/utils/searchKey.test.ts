import { describe, expect, it } from 'vitest'

import { matches } from './searchKey'

describe('matches', () => {
  it('finds a word typed without its accents, and with them', () => {
    expect(matches('coric', 'Ćorić i Šašić')).toBe(true)
    expect(matches('SASIC', 'Ćorić i Šašić')).toBe(true)
    expect(matches('Šašić', 'sasic')).toBe(true)
    expect(matches('djordje', 'Đorđe')).toBe(true)
    expect(matches('Dorde', 'Đorđe')).toBe(true)
    expect(matches('đorđe', 'Đorđe')).toBe(true)
  })
  it('looks in every text given, and says no otherwise', () => {
    expect(matches('milk', 'Shopping', undefined, 'oat milk')).toBe(true)
    expect(matches('bread', 'Shopping', 'oat milk')).toBe(false)
    expect(matches('  ', 'anything')).toBe(true)
  })
})
