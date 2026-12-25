import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'
import { text } from '../../utils/text'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody(event)
  const now = new Date().toISOString()
  await d1(event)
    .prepare(
      'insert into notes (id, owner_id, title, body, created_at, updated_at) values (?, ?, ?, ?, ?, ?)',
    )
    .bind(
      crypto.randomUUID(),
      user.id,
      text(body?.title, 'title', 200),
      text(body?.body, 'body', 20_000, true),
      now,
      now,
    )
    .run()
  return { ok: true }
})
