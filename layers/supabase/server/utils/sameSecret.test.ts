import { describe, expect, it } from 'vitest'

import { sameSecret } from './sameSecret'

describe('a shared secret', () => {
  it('matches only itself, and nothing matches a secret that is not set', () => {
    expect(sameSecret('abc', 'abc')).toBe(true)
    expect(sameSecret('abd', 'abc')).toBe(false)
    expect(sameSecret('ab', 'abc')).toBe(false)
    expect(sameSecret(undefined, 'abc')).toBe(false)
    expect(sameSecret('', '')).toBe(false)
  })
})
