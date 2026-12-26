import { describe, expect, it } from 'vitest'

import { toProfile } from './profile'

const row = { id: 'u', name: 'Ada', email: 'ada@example.com', createdAt: '2026-01-02T03:04:05Z' }

describe('toProfile', () => {
  it('reads a new account: a member, no picture, no preferences', () => {
    expect(toProfile(row)).toMatchObject({ role: 'member', avatarUrl: null, uiPrefs: {} })
  })
  it('keeps what is stored, and calls only an admin an admin', () => {
    const stored = { ...row, role: 'admin', image: '/a.png', uiPrefs: '{"theme":"dark"}' }
    expect(toProfile(stored)).toMatchObject({
      role: 'admin',
      avatarUrl: '/a.png',
      uiPrefs: { theme: 'dark' },
    })
    expect(toProfile({ ...row, role: 'owner' }).role).toBe('member')
  })
})
