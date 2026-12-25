import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { results } = await d1(event)
    .prepare(
      `select id, owner_id as userId, title, body, created_at as createdAt, updated_at as updatedAt
       from notes where owner_id = ? order by updated_at desc`,
    )
    .bind(user.id)
    .all()
  return results
})
