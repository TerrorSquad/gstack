import { describe, expect, it } from 'vitest'

import { bareUrl } from './bareUrl'

describe('bareUrl', () => {
  it('cuts the query and the fragment, keeps the rest', () => {
    expect(bareUrl('https://x.test/a?b=1#c')).toBe('https://x.test/a')
    expect(bareUrl('/auth/set-password#access_token=a')).toBe('/auth/set-password')
    expect(bareUrl('/notes')).toBe('/notes')
  })
})
