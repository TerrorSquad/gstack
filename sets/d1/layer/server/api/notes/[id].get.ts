import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const note = await d1(event)
    .prepare(
      `select id, owner_id as userId, title, body, created_at as createdAt, updated_at as updatedAt
       from notes where id = ? and owner_id = ?`,
    )
    .bind(getRouterParam(event, 'id'), user.id)
    .first()
  if (!note) throw createError({ statusCode: 404, message: 'not found' })
  return note
})
