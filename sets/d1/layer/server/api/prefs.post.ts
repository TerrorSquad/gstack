import { d1 } from '../utils/d1'
import { mergePrefs } from '../utils/prefs'
import { requireUser } from '../utils/requireUser'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const kept = mergePrefs(user.uiPrefs, await readBody(event))
  await d1(event)
    .prepare('update user set uiPrefs = ? where id = ?')
    .bind(JSON.stringify(kept), user.id)
    .run()
  return kept
})
