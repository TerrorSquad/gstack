import { d1 } from '../utils/d1'
import { checkedPrefs, SAVE_PREFS } from '../utils/prefs'
import { requireUser } from '../utils/requireUser'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const changes = checkedPrefs(await readBody(event))
  const row = await d1(event)
    .prepare(SAVE_PREFS)
    .bind(JSON.stringify(changes), user.id)
    .first<{ uiPrefs: string }>()
  return JSON.parse(row!.uiPrefs) as Record<string, unknown>
})
