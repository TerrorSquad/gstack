import { describe, expect, it } from 'vitest'

import { shadowed } from './env-shadow'

describe('shadowed Supabase variables', () => {
  it('says which name wins when two that mean the same hold different values', () => {
    expect(shadowed({ SUPABASE_KEY: 'new', SUPABASE_ANON_KEY: 'old' })).toEqual([
      'SUPABASE_KEY wins: SUPABASE_ANON_KEY is set to something else and ignored',
    ])
    expect(
      shadowed({
        SUPABASE_URL: 'b',
        NUXT_PUBLIC_SUPABASE_URL: 'a',
        SUPABASE_SERVICE_ROLE_KEY: 's',
      }),
    ).toEqual(['NUXT_PUBLIC_SUPABASE_URL wins: SUPABASE_URL is set to something else and ignored'])
  })

  it('says nothing about one name, or the same value twice', () => {
    expect(
      shadowed({ SUPABASE_KEY: 'k', SUPABASE_ANON_KEY: 'k', SUPABASE_SECRET_KEY: '' }),
    ).toEqual([])
  })
})
