import { describe, expect, it } from 'vitest'

import { guidePages } from './guide'

const files = {
  '../../../content/en/index.md': '# Help\n\nStart here.',
  '../../../content/en/b-sharing.md': '# Sharing a note\n',
  '../../../content/en/a-first.md': 'no heading',
  '../../../content/sr/index.md': '# Pomoć\n',
}

describe('guidePages', () => {
  it('lists the start page first, then by file name, titled by the first heading', () => {
    expect(guidePages(files, 'en').map(({ slug, title }) => [slug, title])).toEqual([
      ['index', 'Help'],
      ['a-first', 'a-first'],
      ['b-sharing', 'Sharing a note'],
    ])
  })

  it('reads the reader’s language, and English where a page is not translated', () => {
    expect(guidePages(files, 'sr').map((p) => p.title)).toEqual([
      'Pomoć',
      'a-first',
      'Sharing a note',
    ])
  })
})
