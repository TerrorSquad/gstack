import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'

// The account and, by the foreign keys, everything that was its own.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await d1(event).prepare('delete from user where id = ?').bind(user.id).run()
  return { ok: true }
})
