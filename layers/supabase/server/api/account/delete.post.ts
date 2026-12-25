import type { Database } from '#shared/types/database.types'

import { serverSupabaseClient, serverSupabaseServiceRole } from '#supabase/server'

// GDPR self-service account deletion. Deletes the caller's own auth user; the
// profile + notes + notifications cascade from the FK on delete. Requires the
// service role (a user can't delete themselves via the anon/client key).
export default defineEventHandler(async (event) => {
  const client = await serverSupabaseClient(event)
  const {
    data: { user },
  } = await client.auth.getUser()
  if (!user) throw createError({ statusCode: 401, message: 'unauthorized' })
  if (!useRuntimeConfig(event).supabase.secretKey)
    throw createError({ statusCode: 500, message: 'NUXT_SUPABASE_SECRET_KEY not set' })

  const db = serverSupabaseServiceRole<Database>(event)
  const fail = (message: string) => createError({ statusCode: 500, message })
  const refuse = (reason: 'lastAdmin' | 'subscription') =>
    createError({ statusCode: 409, message: reason, data: { reason } })

  const { data: me, error: mine } = await db
    .from('profiles')
    .select('tenant_id, role')
    .eq('id', user.id)
    .single()
  if (mine) throw fail(mine.message)

  const colleagues = () =>
    db
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', me.tenant_id)
      .neq('id', user.id)
  const [all, admins] = await Promise.all([colleagues(), colleagues().eq('role', 'admin')])
  if (all.error || admins.error) throw fail((all.error ?? admins.error)!.message)

  // a team without an admin can invite, promote and remove nobody
  if (me.role === 'admin' && all.count && !admins.count) throw refuse('lastAdmin')
  // strip:billing
  if (!all.count) {
    // the payment provider would go on charging for a team nobody can reach
    const { count, error } = await db
      .from('subscriptions')
      .select('tenant_id', { count: 'exact', head: true })
      .eq('tenant_id', me.tenant_id)
      .neq('status', 'canceled')
    if (error) throw fail(error.message)
    if (count) throw refuse('subscription')
  }
  // /strip:billing

  const { error } = await db.auth.admin.deleteUser(user.id)
  if (error) throw fail(error.message)
  // the team of one goes with its account: its name is often the person's own
  if (!all.count) {
    const { error: gone } = await db.from('tenants').delete().eq('id', me.tenant_id)
    if (gone) throw fail(gone.message)
  }
  return { ok: true }
})
