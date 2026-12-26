import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'

// An admin reads everyone's, anyone else their own.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { results } = await d1(event)
    .prepare(
      `select id, owner_id as userId, message, page, context, screenshot <> '' as hasScreenshot,
         created_at as createdAt
       from feedback where ? or owner_id = ? order by created_at desc`,
    )
    .bind(user.role === 'admin' ? 1 : 0, user.id)
    .all()
  return results
})
