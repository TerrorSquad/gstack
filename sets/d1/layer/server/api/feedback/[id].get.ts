import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'

// One report's picture: for who sent it, or an admin.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const row = await d1(event)
    .prepare('select screenshot from feedback where id = ? and (? or owner_id = ?)')
    .bind(getRouterParam(event, 'id'), user.role === 'admin' ? 1 : 0, user.id)
    .first<{ screenshot: string }>()
  if (!row) throw createError({ statusCode: 404, message: 'not found' })
  return row
})
