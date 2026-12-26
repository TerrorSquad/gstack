import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '#shared/types/database.types'

/** A team's notes, newest first, for the callers that come with an API key. They run with the service role, past
 *  every row rule, so the filter by tenant here is the only one. */
export async function tenantNotes(db: SupabaseClient<Database>, tenant: string) {
  const { data, error } = await db
    .from('notes')
    .select('id, title, body, created_at, updated_at')
    .eq('tenant_id', tenant)
    .order('created_at', { ascending: false })
  if (error) throw createError({ statusCode: 500, message: error.message })
  return data
}
