import type { Event } from '@sentry/nuxt'

import { bareUrl } from './bareUrl.ts'

// Strip request bodies, credentials and address parameters from Sentry events before they leave the process. Bodies
// carry customer data, emails and passwords; Sentry's default scrubbing doesn't remove a whole JSON body, and its
// addresses keep the fragment. Shared by the client and server config, behind `dataCollection` (which already asks for
// none of it) in case an integration attaches it anyway.
export function scrubSentryEvent<T extends Event>(event: T): T {
  if (event.request) {
    delete event.request.data
    delete event.request.cookies
    delete event.request.query_string
    if (event.request.url) event.request.url = bareUrl(event.request.url)
    const h = event.request.headers
    if (h)
      for (const k of Object.keys(h))
        if (/^(authorization|cookie|apikey|x-api-key)$/i.test(k)) delete h[k]
        else if (/^referr?er$/i.test(k)) h[k] = bareUrl(h[k]!)
  }
  for (const { data } of event.breadcrumbs ?? [])
    for (const key of ['url', 'from', 'to'])
      if (data && typeof data[key] === 'string') data[key] = bareUrl(data[key])
  return event
}
