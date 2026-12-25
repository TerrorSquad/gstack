// Everything the browser tests ask of the database. A project on another database replaces this file.
import type { APIRequestContext } from '@playwright/test'

import { execFileSync } from 'node:child_process'

import kit from '../kit.config'
import { ADMIN, PASSWORD } from '../scripts/seed/fixtures'

const origin = new URL(kit.serve.e2e.url).origin

/** A query on the local database, through wrangler, which owns its files. */
function sql<T>(command: string, tries = 10): T[] {
  try {
    const out = execFileSync(
      'pnpm',
      ['exec', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', command],
      { encoding: 'utf8' },
    )
    return JSON.parse(out)[0].results
  } catch (error) {
    // the running Worker and the other test workers write to the same SQLite file
    if (tries > 1 && String((error as { stdout?: string }).stdout).includes('SQLITE_BUSY'))
      return sql(command, tries - 1)
    throw error
  }
}
const quoted = (value: string) => `'${value.replaceAll("'", "''")}'`

const auth = (path: string, body: unknown) =>
  fetch(`${origin}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify(body),
  })

async function addAdmin(email: string, password: string, name: string) {
  const made = await auth('sign-up/email', { email, password, name })
  if (!made.ok) throw new Error(`sign up ${email}: ${made.status} ${await made.text()}`)
  sql(`update user set role = 'admin' where email = ${quoted(email)}`)
  // signing up signs in; a new account should be signed in nowhere
  sql(`delete from session where userId = (select id from user where email = ${quoted(email)})`)
}

/** A fresh admin of their own, for specs that change account-wide state (2FA, sessions). Returns the login email. */
export async function newTenantAdmin(password: string): Promise<string> {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await addAdmin(email, password, 'E2E Admin')
  return email
}

/** The admin the specs share. */
export async function ensureAdmin(): Promise<void> {
  if (!sql(`select 1 from user where email = ${quoted(ADMIN.email)}`).length)
    await addAdmin(ADMIN.email, PASSWORD, ADMIN.fullName)
}

export async function userOf(email: string) {
  const [user] = sql<{ name: string; image: string | null }>(
    `select name, image from user where email = ${quoted(email)}`,
  )
  if (!user) throw new Error(`no account ${email}`)
  return { name: user.name, avatarUrl: user.image }
}

export const canSignIn = async (email: string, password: string) =>
  (await auth('sign-in/email', { email, password })).ok

/** The token of the reset link, read from where Better Auth keeps it. */
export async function resetToken(email: string, _request: APIRequestContext): Promise<string> {
  const [row] = sql<{ identifier: string }>(
    `select identifier from verification where identifier like 'reset-password:%'
     and value = (select id from user where email = ${quoted(email)})`,
  )
  return row?.identifier.split(':')[1] ?? ''
}
