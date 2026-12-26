import { describe, expect, it } from 'vitest'

import { noteError, recentErrors, reportContext } from './report'

describe('what goes with a report', () => {
  it('keeps the last five errors, without what addresses carry', () => {
    for (let i = 1; i <= 7; i++)
      noteError(new Error(`e${i} at https://a.test/x?token=abc#access_token=def end`))
    expect(recentErrors()).toHaveLength(5)
    expect(recentErrors()[0]).toBe('e3 at https://a.test/x end')
    expect(recentErrors().join()).not.toMatch(/token/)
  })
  it('fits the column, however long the errors are', () => {
    noteError('x'.repeat(5000))
    expect(reportContext({ screen: '1x1' }).length).toBeLessThanOrEqual(2000)
  })
})
