import { serverAuth } from '../../utils/auth'
import { requireUser } from '../../utils/requireUser'

/** How many recovery codes are left. The codes themselves are only shown when they are made. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  if (!user.twoFactorEnabled) return { left: 0 }
  const { backupCodes } = await serverAuth(event).api.viewBackupCodes({ body: { userId: user.id } })
  return { left: backupCodes.length }
})
