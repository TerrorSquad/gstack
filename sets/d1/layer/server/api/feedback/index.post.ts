import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'
import { text } from '../../utils/text'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody(event)
  await d1(event)
    .prepare(
      'insert into feedback (id, owner_id, message, page, created_at) values (?, ?, ?, ?, ?)',
    )
    .bind(
      crypto.randomUUID(),
      user.id,
      text(body?.message, 'message', 4000),
      text(body?.page, 'page', 500, true),
      new Date().toISOString(),
    )
    .run()
  return { ok: true }
})
