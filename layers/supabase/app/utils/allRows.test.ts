import { describe, expect, it } from 'vitest'

import { allRows } from './allRows'

const table = Array.from({ length: 7 }, (_, i) => i)
const page = (from: number, to: number) =>
  Promise.resolve({ data: table.slice(from, to + 1), error: null })

describe('allRows', () => {
  it('reads past the first page, also when the last one is full', async () => {
    expect(await allRows(page, 3)).toEqual(table)
    expect(await allRows(page, 7)).toEqual(table)
  })
  it('takes an answer with neither rows nor an error as an empty table', async () => {
    expect(await allRows(() => Promise.resolve({ data: null, error: null }))).toEqual([])
  })
  it('passes an error on instead of returning part of the table', async () => {
    await expect(
      allRows(() => Promise.resolve({ data: null, error: new Error('no') })),
    ).rejects.toThrow('no')
  })
})
