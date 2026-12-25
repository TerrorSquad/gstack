import { describe, expect, it, vi } from 'vitest'

import { mergePrefs } from './prefs'

vi.stubGlobal('createError', (e: { message: string }) => new Error(e.message))

describe('mergePrefs', () => {
  it('lays changes over what is stored', () => {
    expect(mergePrefs('{"theme":"dark","font":"geist"}', { theme: 'light' })).toEqual({
      theme: 'light',
      font: 'geist',
    })
  })

  it('refuses an unknown key and a value the app would not show', () => {
    expect(() => mergePrefs('{}', { admin: true })).toThrow(/admin/)
    expect(() => mergePrefs('{}', { textSize: 300 })).toThrow(/textSize/)
  })
})
