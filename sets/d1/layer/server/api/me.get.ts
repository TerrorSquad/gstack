import { serverAuth } from '../utils/auth'
import { toProfile } from '../utils/profile'

export default defineEventHandler(async (event) => {
  const session = await serverAuth(event).api.getSession({ headers: event.headers })
  return session ? toProfile(session.user) : null
})
