// Everything the browser tests ask of the database. A project on another database replaces this file.
import type { APIRequestContext } from '@playwright/test'

import { createClient } from '@supabase/supabase-js'
import { config } from 'dotenv'

config({ quiet: true })

/** The local database with the service role, past the row rules. */
export const adminDb = () =>
  createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

/** A fresh tenant with its admin, for specs that change account-wide state (2FA, sessions). Returns the login email. */
export async function newTenantAdmin(password: string): Promise<string> {
  const db = adminDb()
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  const { error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: 'E2E Admin', company_name: `E2E ${email}` },
  })
  if (error) throw error
  return email
}

/** The admin the specs share; the seed makes this one. */
export async function ensureAdmin(): Promise<void> {}

export async function profileOf(email: string) {
  const { data, error } = await adminDb().from('profiles').select('*').eq('email', email).single()
  if (error) throw error
  return data
}

/** A member of that tenant, moved there the way the seed does it. */
export async function joinTeam(tenantId: string, password: string): Promise<string> {
  const { id } = await profileOf(await newTenantAdmin(password))
  const { error } = await adminDb()
    .from('profiles')
    .update({ tenant_id: tenantId, role: 'member' })
    .eq('id', id)
  if (error) throw error
  return id
}

export async function userOf(email: string) {
  const { data, error } = await adminDb().from('profiles').select('*').eq('email', email).single()
  if (error) throw error
  return { name: data.full_name, avatarUrl: data.avatar_url }
}

export const canSignIn = async (email: string, password: string) =>
  !(await adminDb().auth.signInWithPassword({ email, password })).error

/** The token in the reset mail, once it arrives: local Supabase keeps its mail in Mailpit. */
export async function resetToken(email: string, request: APIRequestContext): Promise<string> {
  const mail = 'http://127.0.0.1:54324/api/v1'
  const found = await (await request.get(`${mail}/search?query=to:${email}`)).json()
  const id = found.messages[0]?.ID
  if (!id) return ''
  const { HTML } = await (await request.get(`${mail}/message/${id}`)).json()
  return /token_hash=([^&"]+)/.exec(HTML)?.[1] ?? ''
}
