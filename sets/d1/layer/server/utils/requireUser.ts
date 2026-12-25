import type { H3Event } from 'h3'

import { serverAuth } from './auth'

/** The signed-in person, or 401. Every route that touches someone's data starts here (access.test.ts checks). */
export async function requireUser(event: H3Event) {
  const session = await serverAuth(event).api.getSession({ headers: event.headers })
  if (!session) throw createError({ statusCode: 401, message: 'unauthorized' })
  return { ...session.user, sessionId: session.session.id }
}
