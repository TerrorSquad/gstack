import { describe, expect, it } from 'vitest'

import { dropLayers, stripBlocks } from './strip'

describe('stripBlocks', () => {
  it('removes what a marked block holds, markers too, in script and template', () => {
    const source = [
      'keep 1',
      '  // strip:data',
      '  gone',
      '  // /strip:data',
      'keep 2',
      '  <!-- strip:data -->',
      '  <gone />',
      '  <!-- /strip:data -->',
      'keep 3',
    ].join('\n')
    expect(stripBlocks(source, 'data')).toBe('keep 1\nkeep 2\nkeep 3')
  })

  it('leaves blocks of another tag alone', () => {
    const source = '// strip:billing\nx\n// /strip:billing'
    expect(stripBlocks(source, 'data')).toBe(source)
  })

  it('refuses a block that is never closed, so half a file is not lost quietly', () => {
    expect(() => stripBlocks('// strip:data\nx', 'data')).toThrow(/never closed/)
  })
})

describe('dropLayers', () => {
  it('takes the layers out of extends, with the comments above them', () => {
    const config = [
      '  extends: [',
      "    './layers/ui',",
      '    // The database.',
      "    './layers/supabase',",
      "    './layers/marketing',",
      '  ],',
    ].join('\n')
    expect(dropLayers(config, ['supabase'])).toBe(
      ['  extends: [', "    './layers/ui',", "    './layers/marketing',", '  ],'].join('\n'),
    )
  })
})
