import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'

// Without the session tokens: the browser never needs another device's.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { results } = await d1(event)
    .prepare(
      `select id, coalesce(userAgent, '') as userAgent, coalesce(ipAddress, '') as ip, updatedAt as lastSeen
       from session where userId = ? and expiresAt > ? order by updatedAt desc`,
    )
    .bind(user.id, new Date().toISOString())
    .all<{ id: string; userAgent: string; ip: string; lastSeen: string }>()
  return results.map((s) => Object.assign(s, { current: s.id === user.sessionId }))
})
