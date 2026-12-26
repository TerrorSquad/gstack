import { d1 } from '../../utils/d1'
import { requireUser } from '../../utils/requireUser'
import { text } from '../../utils/text'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody(event)
  const screenshot = text(body?.screenshot, 'screenshot', 700_000, true)
  if (screenshot && !/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(screenshot))
    throw createError({ statusCode: 400, message: 'screenshot: not an image' })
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
