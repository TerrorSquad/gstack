import type { H3Event } from 'h3'

import { betterAuth } from 'better-auth'

import { authOptions } from './authOptions'
import { d1 } from './d1'
import { sendMail } from './mail'

export function serverAuth(event: H3Event) {
  const config = useRuntimeConfig(event)
  if (config.authSecret.length < 32)
    throw createError({ statusCode: 500, message: 'NUXT_AUTH_SECRET is not set, or is too short' })
  return betterAuth(
    authOptions({
      database: d1(event),
      secret: config.authSecret,
      // Cloudflare routes by host name, so the request's own origin is safe to put in mail
      baseURL: getRequestURL(event).origin,
      rateLimit: config.authRateLimit !== 'off',
      mail: (to, subject, link) => sendMail(event, to, subject, link),
      social: {
        ...(config.githubClientId && {
          github: { clientId: config.githubClientId, clientSecret: config.githubClientSecret },
        }),
        ...(config.googleClientId && {
          google: { clientId: config.googleClientId, clientSecret: config.googleClientSecret },
        }),
      },
    }),
  )
}
