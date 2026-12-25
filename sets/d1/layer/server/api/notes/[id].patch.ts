import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'
import { text } from '../../utils/text'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody(event)
  const { meta } = await d1(event)
    .prepare('update notes set title = ?, body = ?, updated_at = ? where id = ? and owner_id = ?')
    .bind(
      text(body?.title, 'title', 200),
      text(body?.body, 'body', 20_000, true),
      new Date().toISOString(),
      getRouterParam(event, 'id'),
      user.id,
    )
    .run()
  if (!meta.changes) throw createError({ statusCode: 404, message: 'not found' })
  return { ok: true }
})
