import { describe, expect, it } from 'vitest'

import { rewriteEnv } from './setup'

describe('rewriteEnv', () => {
  it('flips picked flags on and unpicked flags off', () => {
    const input = ['NUXT_PUBLIC_POSTHOG_ENABLED=false'].join('\n')
    expect(rewriteEnv(input, new Set(['posthog']))).toContain('NUXT_PUBLIC_POSTHOG_ENABLED=true')
    expect(rewriteEnv('NUXT_PUBLIC_POSTHOG_ENABLED=true', new Set())).toContain(
      'NUXT_PUBLIC_POSTHOG_ENABLED=false',
    )
  })

  it('preserves existing unrelated keys, comments, and blank lines', () => {
    const input = ['# my notes', 'CUSTOM_KEY=keepme', '', 'NUXT_SITE_URL=http://x'].join('\n')
    const out = rewriteEnv(input, new Set())
    expect(out).toContain('# my notes')
    expect(out).toContain('CUSTOM_KEY=keepme')
    expect(out).toContain('NUXT_SITE_URL=http://x')
    expect(out).toMatch(/# my notes\nCUSTOM_KEY=keepme\n\n/) // order + blank preserved
  })

  it('appends missing required and optional keys as stubs with hints for picks', () => {
    const out = rewriteEnv('', new Set(['posthog']))
    expect(out).toContain('NUXT_PUBLIC_POSTHOG_KEY=')
    expect(out).toContain('NUXT_PUBLIC_POSTHOG_HOST= # defaults to https://us.i.posthog.com')
  })

  it('does not re-stub a key that is already present', () => {
    const input = 'NUXT_PUBLIC_POSTHOG_KEY=already-set'
    const out = rewriteEnv(input, new Set(['posthog']))
    const matches = out.match(/^NUXT_PUBLIC_POSTHOG_KEY=/gm) ?? []
    expect(matches).toHaveLength(1)
    expect(out).toContain('NUXT_PUBLIC_POSTHOG_KEY=already-set')
  })

  it('does not add keys for unpicked integrations', () => {
    const out = rewriteEnv('', new Set())
    expect(out).not.toContain('NUXT_PUBLIC_POSTHOG_KEY')
  })
})
