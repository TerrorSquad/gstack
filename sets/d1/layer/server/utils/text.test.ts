import { describe, expect, it, vi } from 'vitest'

import { text } from './text'

vi.stubGlobal('createError', (e: { message: string }) => new Error(e.message))

describe('text', () => {
  it('trims, and refuses what is empty, too long or not a string', () => {
    expect(text('  Ada ', 'name', 10)).toBe('Ada')
    expect(() => text('   ', 'name', 10)).toThrow(/name/)
    expect(() => text(7, 'name', 10)).toThrow(/name/)
    expect(() => text('abcdefghijk', 'name', 10)).toThrow(/1 to 10/)
  })
  it('lets an optional one be empty', () => {
    expect(text(undefined, 'body', 10, true)).toBe('')
  })
})
