import * as Sentry from '@sentry/nuxt'

import { scrubSentryEvent } from './app/utils/scrubSentryEvent.ts'

Sentry.init({
  // `nuxt generate` runs this file as it is, outside the app, where Nuxt's helpers do not exist
  dsn: typeof useRuntimeConfig === 'function' ? useRuntimeConfig().public.sentryDsn : '',
  environment: import.meta.dev ? 'development' : 'production',
  tracesSampleRate: 0.1,
  enabled: !import.meta.dev,
  // Sentry 11 collects IPs, cookies, query strings and bodies unless told otherwise.
  dataCollection: {
    userInfo: false,
    cookies: false,
    urlQueryParams: false,
    httpBodies: [],
    stackFrameVariables: false,
  },
  beforeSend: scrubSentryEvent,
  // traces carry addresses too
  beforeSendTransaction: scrubSentryEvent,
})
