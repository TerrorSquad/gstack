import { serverAuth } from '../../utils/auth'
import { d1 } from '../../utils/d1'
import { text } from '../../utils/text'

// A lost phone: a recovery code signs in and takes the authenticator off, so a new one can be set up. Both at once, or
// a signed-in session alone could turn two-factor login off.
export default defineEventHandler(async (event) => {
  const code = text((await readBody(event))?.code, 'code', 40)
  const response = await serverAuth(event).api.verifyBackupCode({
    body: { code },
    headers: event.headers,
    asResponse: true,
  })
  if (!response.ok) throw createError({ statusCode: 401, message: 'code not accepted' })
  const { user } = (await response.json()) as { user: { id: string } }
  const db = d1(event)
  await db.batch([
    db.prepare('update user set twoFactorEnabled = 0 where id = ?').bind(user.id),
    db.prepare('delete from twoFactor where userId = ?').bind(user.id),
  ])
  for (const cookie of response.headers.getSetCookie())
    appendResponseHeader(event, 'set-cookie', cookie)
  return { ok: true }
})
