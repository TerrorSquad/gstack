import type { Profile } from '#shared/types'

interface Row {
  id: string
  name: string
  email: string
  role?: string | null
  image?: string | null
  createdAt: Date | string
  uiPrefs?: string | null
}

export const toProfile = (user: Row): Profile => ({
  id: user.id,
  fullName: user.name,
  email: user.email,
  role: user.role === 'admin' ? 'admin' : 'member',
  avatarUrl: user.image ?? null,
  createdAt: new Date(user.createdAt).toISOString(),
  uiPrefs: JSON.parse(user.uiPrefs || '{}'),
})
