// How Better Auth is set up, apart from where it gets its settings, so a test can run it on any SQLite.
import type { BetterAuthOptions } from 'better-auth'

import { twoFactor } from 'better-auth/plugins'

import { PASSWORD_MIN } from '../../../../app/utils/password'

export interface AuthSettings {
  database: NonNullable<BetterAuthOptions['database']>
  secret: string
  baseURL: string
  rateLimit: boolean
  mail: (to: string, subject: string, link: string) => Promise<void>
  social?: BetterAuthOptions['socialProviders']
}

export const authOptions = (s: AuthSettings) =>
  ({
    appName: 'GStack',
    secret: s.secret,
    baseURL: s.baseURL,
    database: s.database,
    socialProviders: s.social,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => s.mail(user.email, 'Reset your password', url),
    },
    emailVerification: {
      // only a changed address is confirmed; signing up is not held back for it
      sendVerificationEmail: ({ user, url }) =>
        s.mail(user.email, 'Confirm your email address', url),
    },
    user: {
      changeEmail: { enabled: true },
      additionalFields: {
        role: { type: 'string', defaultValue: 'member', input: false },
        uiPrefs: { type: 'string', defaultValue: '{}', input: false },
      },
    },
    // a Worker's memory does not last, so the counts are in the database
    rateLimit: { enabled: s.rateLimit, storage: 'database' },
    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    plugins: [twoFactor()],
    databaseHooks: {
      session: {
        create: {
          // Better Auth asks for the code after a password only. A social login to an account with two-factor on
          // gets no session, so it is not a way around the code.
          before: async (session, context) => {
            if (!context?.path?.startsWith('/callback/') && context?.path !== '/sign-in/social')
              return
            const user = await context.context.internalAdapter.findUserById(session.userId)
            if ((user as { twoFactorEnabled?: boolean } | null)?.twoFactorEnabled) return false
          },
        },
      },
    },
  }) satisfies BetterAuthOptions
