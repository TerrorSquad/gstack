export type Role = 'member' | 'admin'

export type NotificationType = 'note_created'

export interface Tenant {
  id: string
  name: string
}

export interface Profile {
  id: string
  // strip:supabase
  tenantId: string
  // /strip:supabase
  fullName: string
  email: string
  role: Role
  avatarUrl: string | null
  createdAt: string
  /** Synced UI preferences (`set_ui_prefs`), raw jsonb; read through normalizePrefs. */
  uiPrefs: Record<string, unknown>
}

export interface Note {
  id: string
  // strip:supabase
  tenantId: string
  // /strip:supabase
  userId: string
  title: string
  body: string
  createdAt: string
  updatedAt: string
}

export interface Feedback {
  id: string
  // strip:supabase
  tenantId: string
  // /strip:supabase
  userId: string
  message: string
  page: string
  /** Screen, browser and recent errors, one per line. */
  context: string
  /** The picture itself is read one at a time (`useFeedback().screenshot`). */
  hasScreenshot: boolean
  createdAt: string
}

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete'

export interface Subscription {
  // strip:supabase
  tenantId: string
  // /strip:supabase
  provider: string
  plan: string
  status: SubscriptionStatus
  currentPeriodEnd: string | null
}

export interface Notification {
  id: string
  recipientId: string
  actorId: string | null
  type: NotificationType
  noteId: string | null
  readAt: string | null
  createdAt: string
}

/** A place the person is signed in. */
export interface DeviceSession {
  id: string
  userAgent: string
  ip: string
  lastSeen: string
  current: boolean
}

export interface ApiKey {
  id: string
  name: string
  /** The start of the key, to tell keys apart; the whole key is shown once. */
  prefix: string
  lastUsedAt: string | null
  revokedAt: string | null
}

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    roles?: Role[]
  }
}
