import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'
import { text } from '../../utils/text'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody(event)
  const screenshot = text(body?.screenshot, 'screenshot', 700_000, true)
  if (screenshot && !/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(screenshot))
    throw createError({ statusCode: 400, message: 'screenshot: not an image' })
  // a report can carry a picture, so one person must not be able to fill the database
  if (user.role !== 'admin') {
    const sent = await d1(event)
      .prepare('select count(*) as n from feedback where owner_id = ? and created_at > ?')
      .bind(user.id, new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
      .first<{ n: number }>()
    if (sent!.n >= 20) throw createError({ statusCode: 429, message: 'daily limit reached' })
  }
  await d1(event)
    .prepare(
      `insert into feedback (id, owner_id, message, page, screenshot, context, created_at)
       values (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      user.id,
      text(body?.message, 'message', 4000),
      text(body?.page, 'page', 500, true),
      screenshot,
      text(body?.context, 'context', 2000, true),
      new Date().toISOString(),
    )
    .run()
  return { ok: true }
})
