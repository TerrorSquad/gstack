import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await d1(event)
    .prepare('delete from notes where id = ? and owner_id = ?')
    .bind(getRouterParam(event, 'id'), user.id)
    .run()
  return { ok: true }
})
