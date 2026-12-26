import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it, vi } from 'vitest'

import { authOptions, type AuthSettings } from './authOptions'

const dir = join(import.meta.dirname, '../../../../migrations')

function migrated() {
  const db = new DatabaseSync(':memory:')
  for (const file of readdirSync(dir).toSorted()) db.exec(readFileSync(join(dir, file), 'utf8'))
  return db
}

const options = (database: DatabaseSync, mail: AuthSettings['mail'] = async () => {}) =>
  authOptions({
    database,
    secret: 'a-secret-for-tests-only-0123456789abcdef',
    baseURL: 'http://localhost:3000',
    rateLimit: false,
    mail,
  })

describe('the mails sign-in sends', () => {
  it('go to the person, with the link they were given', async () => {
    const mail = vi.fn<AuthSettings['mail']>(async () => {})
    const { emailAndPassword, emailVerification } = options(migrated(), mail)
    const sent = { user: { email: 'ada@example.com' }, url: 'https://app.test/link', token: 't' }
    await emailAndPassword.sendResetPassword(sent as never)
    await emailVerification.sendVerificationEmail(sent as never)
    expect(mail.mock.calls.map(([to, , link]) => [to, link])).toEqual([
      ['ada@example.com', 'https://app.test/link'],
      ['ada@example.com', 'https://app.test/link'],
    ])
  })
})

describe('the migrations', () => {
  it('hold every table and column Better Auth expects', async () => {
    const { toBeCreated, toBeAdded } = await getMigrations(options(migrated()))
    expect([...toBeCreated, ...toBeAdded].map((t) => t.table)).toEqual([])
  })

  it('take everything of an account with it', () => {
    const db = migrated()
    db.exec(`insert into user (id, name, email, emailVerified, createdAt, updatedAt, role, uiPrefs)
             values ('u', 'Ada', 'ada@example.com', 0, '', '', 'member', '{}');
             insert into notes (id, owner_id, title, created_at, updated_at) values ('n', 'u', 't', '', '');
             insert into feedback (id, owner_id, message, created_at) values ('f', 'u', 'm', '');
             delete from user where id = 'u'`)
    const left = db
      .prepare('select (select count(*) from notes) + (select count(*) from feedback) as n')
      .get()
    expect(left).toEqual({ n: 0 })
  })

  it('take a sign-up, and make nobody an admin by asking', async () => {
    const db = migrated()
    const auth = betterAuth(options(db))
    const asked = { role: 'admin' } as object
    const { headers } = await auth.api.signUpEmail({
      body: { name: 'Ada', email: 'ada@example.com', password: 'Demo123!Demo123', ...asked },
      returnHeaders: true,
    })
    const cookie = headers.get('set-cookie')!.split(';')[0]!
    await auth.api
      .updateUser({ body: { name: 'Ada L', ...asked }, headers: { cookie } })
      .catch(() => {})
    expect(db.prepare('select role from user').get()).toEqual({ role: 'member' })
  })
})

// Better Auth asks for the second factor after a password only. A social login must not be the way around it.
describe('signing in with GitHub', () => {
  const origin = 'http://localhost:3000'

  async function githubLogin(twoFactorEnabled: number) {
    const db = migrated()
    const auth = betterAuth({
      ...options(db),
      socialProviders: { github: { clientId: 'id', clientSecret: 'secret' } },
    })
    await auth.api.signUpEmail({
      body: { name: 'Ada', email: 'ada@example.com', password: 'Demo123!Demo123' },
    })
    db.exec(`update user set emailVerified = 1, twoFactorEnabled = ${twoFactorEnabled}`)
    db.exec('delete from session')

    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.includes('access_token'))
        return Response.json({ access_token: 'token', token_type: 'bearer' })
      if (url.includes('/user/emails'))
        return Response.json([{ email: 'ada@example.com', primary: true, verified: true }])
      return Response.json({ id: 1, login: 'ada', name: 'Ada', email: 'ada@example.com' })
    })
    const start = await auth.api.signInSocial({ body: { provider: 'github' }, returnHeaders: true })
    const state = new URL(start.response.url!).searchParams.get('state')
    const cookie = start.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ')
    await auth.handler(
      new Request(`${origin}/api/auth/callback/github?code=code&state=${state}`, {
        headers: { cookie },
      }),
    )
    vi.unstubAllGlobals()
    return db.prepare('select count(*) as n from session').get()!.n
  }

  it('signs in an account without two-factor', async () => {
    expect(await githubLogin(0)).toBe(1)
  })

  it('gives no session to an account with two-factor on', async () => {
    expect(await githubLogin(1)).toBe(0)
  })
})
