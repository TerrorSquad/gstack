import { describe, expect, it } from 'vitest'

import { scrubSentryEvent } from './scrubSentryEvent'

describe('scrubSentryEvent', () => {
  it('drops bodies, cookies, query and credential headers, keeps the rest', () => {
    const e = scrubSentryEvent({
      type: undefined,
      request: {
        url: '/api/x',
        data: { password: 'p' },
        cookies: { sb: 't' },
        query_string: 'token=1',
        headers: { Authorization: 'Bearer t', apikey: 'k', 'user-agent': 'ua' },
      },
    })
    expect(e.request).toEqual({ url: '/api/x', headers: { 'user-agent': 'ua' } })
  })
  it('leaves events without a request, or a request without headers, alone', () => {
    expect(scrubSentryEvent({ type: undefined })).toEqual({ type: undefined })
    expect(scrubSentryEvent({ type: undefined, request: { url: '/x', data: 'b' } })).toEqual({
      type: undefined,
      request: { url: '/x' },
    })
  })
  it('keeps a breadcrumb that carries no data', () => {
    const e = scrubSentryEvent({ type: undefined, breadcrumbs: [{ message: 'clicked' }] })
    expect(e.breadcrumbs).toEqual([{ message: 'clicked' }])
  })
  it('takes a request with no address, and breadcrumb data that is none', () => {
    const e = scrubSentryEvent({
      type: undefined,
      request: { data: 'b' },
      breadcrumbs: [{ data: { url: 7 } }],
    })
    expect(e.request).toEqual({})
    expect(e.breadcrumbs?.[0]?.data?.url).toBe(7)
  })
  // an invite or reset link lands with the session in the address
  it('cuts the query and the fragment off every address', () => {
    const link = 'https://x.test/auth/set-password?code=c#access_token=a&refresh_token=r'
    const e = scrubSentryEvent({
      type: undefined,
      request: { url: link, headers: { Referer: link } },
      breadcrumbs: [{ data: { url: link } }, { data: { from: link, to: '/x?code=c' } }],
    })
    expect(JSON.stringify(e)).not.toMatch(/access_token|refresh_token|code=c/)
    expect(e.request?.url).toBe('https://x.test/auth/set-password')
    expect(e.breadcrumbs?.[1]?.data?.to).toBe('/x')
  })
})
