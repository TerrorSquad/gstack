// `pnpm inbox`: what users reported, with screenshots saved to .inbox/. `--watch` prints new ones as they arrive.
// Reads only, from the database .env names; for another: `tsx --env-file=.env.prod scripts/inbox.ts`.
import { createClient } from '@supabase/supabase-js'

import type { Database } from '../shared/types/database.types'

import { inbox } from './inboxPrint'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
const db = createClient<Database>(url, key, { auth: { persistSession: false } })

await inbox(async (since) => {
  const { data, error } = await db
    .from('feedback')
    .select('id, created_at, page, message, context, screenshot, profiles(email)')
    .gt('created_at', since || '1970-01-01')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return data.toReversed().map((r) => Object.assign(r, { who: r.profiles?.email ?? null }))
})
