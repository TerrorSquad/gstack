import { describe, expect, it } from 'vitest'

import {
  dropLayers,
  dropMarkers,
  dropPackageEntries,
  dropTexts,
  mergePackage,
  stripBlocks,
} from './strip'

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

  it('reads the comments of env and toml files too', () => {
    const source = 'keep\n# strip:data\nSUPABASE_URL=\n# /strip:data\nkeep too'
    expect(stripBlocks(source, 'data')).toBe('keep\nkeep too')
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

describe('dropPackageEntries', () => {
  it('takes packages out of both lists, and scripts, and leaves the rest as it was', () => {
    const pkg = JSON.stringify({
      name: 'x',
      scripts: { dev: 'nuxt dev', seed: 'tsx seed' },
      dependencies: { nuxt: '1', pinia: '1' },
      devDependencies: { supabase: '1', vitest: '1' },
    })
    expect(JSON.parse(dropPackageEntries(pkg, ['pinia', 'supabase'], ['seed']))).toEqual({
      name: 'x',
      scripts: { dev: 'nuxt dev' },
      dependencies: { nuxt: '1' },
      devDependencies: { vitest: '1' },
    })
  })
})

describe('dropTexts', () => {
  it('takes whole groups of texts out and gives others new words', () => {
    const texts = JSON.stringify({
      'auth.a': '1',
      'auth.b': '2',
      'authors.c': '3',
      'footer.line': 'old',
    })
    expect(JSON.parse(dropTexts(texts, ['auth'], { 'footer.line': 'new' }))).toEqual({
      'authors.c': '3',
      'footer.line': 'new',
    })
  })

  it('refuses new words for a text that is not there, so a renamed key is noticed', () => {
    expect(() => dropTexts('{}', [], { gone: 'x' })).toThrow(/gone/)
  })
})

describe('mergePackage', () => {
  it('adds what a set brings, its scripts winning, dependencies in order', () => {
    const root = JSON.stringify({
      name: 'x',
      scripts: { dev: 'a', deploy: 'old' },
      dependencies: { nuxt: '1' },
    })
    const extra = JSON.stringify({
      '//': 'note',
      scripts: { deploy: 'new' },
      dependencies: { 'better-auth': '1' },
    })
    const merged = JSON.parse(mergePackage(root, extra))
    expect(merged).toEqual({
      name: 'x',
      scripts: { dev: 'a', deploy: 'new' },
      dependencies: { 'better-auth': '1', nuxt: '1' },
    })
    expect(Object.keys(merged.dependencies)).toEqual(['better-auth', 'nuxt'])
  })
})

describe('dropMarkers', () => {
  it('removes the marker lines and keeps what they hold', () => {
    const text =
      '# strip:data\nA=1\n# /strip:data\n  <!-- strip:supabase -->\n<b />\n  <!-- /strip:supabase -->\n// strip:data\n'
    expect(dropMarkers(text)).toBe('A=1\n<b />\n')
  })

  it('leaves a sentence that only mentions them', () => {
    const text = '// lines sit between `strip:<tag>` comments\n'
    expect(dropMarkers(text)).toBe(text)
  })
})
