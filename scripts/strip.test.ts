import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  dropLayers,
  dropMarkers,
  dropPackageEntries,
  dropTexts,
  checkChoice,
  FEATURES,
  featuresFor,
  mergePackage,
  readme,
  stripBlocks,
  TAGS,
  walk,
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

  it('counts a mark only where a line starts with it, not where one is quoted', () => {
    const source = "const example = '// strip:data'\nkeep // strip:data\n"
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
  it('takes single texts out by their whole name', () => {
    const texts = JSON.stringify({ 'nav.pricing': '1', 'nav.home': '2', 'pricing.title': '3' })
    expect(JSON.parse(dropTexts(texts, ['pricing', 'nav.pricing'], {}))).toEqual({
      'nav.home': '2',
    })
  })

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

describe('checkChoice', () => {
  const ok = (data: string, host: string, features: string[] = []) =>
    checkChoice({ data, host, features } as never)

  it('takes the combinations that are tested', () => {
    expect(ok('supabase', 'vercel', ['admin', 'billing', 'pricing'])).toEqual([])
    expect(ok('d1', 'cloudflare', ['feedback'])).toEqual([])
    expect(ok('none', 'cloudflare', ['changelog'])).toEqual([])
    expect(ok('none', 'vercel')).toEqual([])
  })

  it('refuses a host the data is not tested on', () => {
    expect(ok('d1', 'vercel')).toEqual(['d1 runs on cloudflare, not vercel'])
    expect(ok('supabase', 'cloudflare')).toEqual(['supabase runs on vercel, not cloudflare'])
  })

  it('refuses a feature the set does not have, and one nobody has', () => {
    expect(ok('d1', 'cloudflare', ['billing', 'pricing'])).toEqual(['billing needs supabase'])
    expect(ok('none', 'vercel', ['feedback'])).toEqual(['feedback needs a database'])
    expect(ok('none', 'vercel', ['chat'])).toEqual(['no feature called chat'])
  })

  it('keeps pricing for billing, which shows its plans', () => {
    expect(ok('supabase', 'vercel', ['billing'])).toEqual(['billing needs pricing'])
  })

  it('offers a site no feature that needs someone signed in', () => {
    expect(featuresFor('none')).toEqual([
      'pricing',
      'terms',
      'changelog',
      'roadmap',
      'analytics',
      'docs',
    ])
    expect(featuresFor('supabase')).toEqual(Object.keys(FEATURES))
  })
})

describe('the marks in this repo', () => {
  const root = join(import.meta.dirname, '..')
  const marked = walk(root)
    .filter((file) => !file.startsWith('scripts/strip'))
    .map((file) => [file, readFileSync(join(root, file), 'utf8')] as const)
    .filter(([, text]) => /^[ \t]*(\/\/|#|<!--) \/?strip:/m.test(text))

  it('name something that can be removed, and are all closed', () => {
    expect(marked.length).toBeGreaterThan(10)
    const unknown = marked.flatMap(([file, text]) =>
      [...text.matchAll(/strip:([a-z0-9-]+)/g)]
        .filter((m) => !TAGS.includes(m[1]!))
        .map((m) => `${file}: strip:${m[1]}`),
    )
    expect(unknown).toEqual([])
    // blocks may sit inside one another, never across one another: removing the inner one would lose a mark
    const crossed = marked.flatMap(([file, text]) => {
      const open: string[] = []
      for (const [, closing, tag] of text.matchAll(
        /^[ \t]*(?:\/\/|#|<!--) (\/?)strip:([a-z0-9-]+)/gm,
      ))
        if (!closing) open.push(tag!)
        else if (open.pop() !== tag) return [`${file}: /strip:${tag}`]
      return open.map((tag) => `${file}: strip:${tag} is never closed`)
    })
    expect(crossed).toEqual([])
  })
})

describe('the going-live list', () => {
  const list = () => readFileSync('docs/going-live.md', 'utf8')
  const without = (...tags: string[]) => tags.reduce(stripBlocks, list())

  it('is linked from every new README', () => {
    for (const data of ['supabase', 'd1', 'none'] as const)
      expect(readme('App', 'app', { data, host: 'vercel', features: [] })).toContain(
        'docs/going-live.md',
      )
  })
  it('names only what the project is on', () => {
    expect(without('supabase', 'vercel')).not.toMatch(/Supabase|Vercel/)
    expect(without('d1')).not.toMatch(/\bD1\b|wrangler/)
    expect(without('supabase', 'd1', 'data', 'vercel')).not.toMatch(/Supabase|\bD1\b|Vercel/)
  })
})

/** What a README points at that is not there: a heading of its own, or a file of the repository. */
const broken = (text: string) => {
  const shown = text.replace(/<!--[\s\S]*?-->|```[\s\S]*?```/g, '')
  const headings = [...shown.matchAll(/^#{2,3} (.+)$/gm)].map((m) =>
    m[1]!
      .toLowerCase()
      .replace(/[^\p{L}\p{N} -]/gu, '')
      .replaceAll(' ', '-'),
  )
  const anchors = new Set(headings)
  const targets = [...shown.matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)].map(
    (m) => m[1] ?? m[2]!,
  )
  return targets.filter((target) =>
    target.startsWith('#')
      ? !anchors.has(target.slice(1))
      : !/^(https?:|\.\.\/\.\.\/)/.test(target) && !existsSync(target),
  )
}

describe('a new README', () => {
  const sections = (text: string) =>
    [...text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/^## (.+)$/gm)].map((m) => m[1])
  const made = (data: 'supabase' | 'd1' | 'none', about = {}) =>
    readme('App', 'app', { data, host: 'vercel', features: ['feedback'] }, about)
  const open = {
    open: true,
    repo: 'me/app',
    description: 'Does one thing well.',
    homepage: 'https://app.example',
  }

  it('points only at what is there', () => {
    for (const data of ['supabase', 'd1', 'none'] as const)
      for (const about of [{}, open]) expect(broken(made(data, about))).toEqual([])
  })
  it('has the sections in one order, and the open source ones only for public code', () => {
    const always = ['Quick start', 'What it does', 'What it will never do']
    expect(sections(made('d1'))).toEqual([...always, 'Deploy and configure', 'Check it'])
    expect(sections(made('d1', open))).toEqual([
      'Why',
      ...always,
      'Deploy and configure',
      'Check it',
      'Contributing',
      'License',
    ])
    expect(made('d1')).not.toMatch(/img\.shields\.io|Releases/)
  })
  it('says what it is and where it runs, from what setup was told', () => {
    const text = made('d1', open)
    expect(text).toContain('**Does one thing well.**')
    expect(text).toContain('[Live](https://app.example)')
    expect(text).toContain('img.shields.io/github/v/release/me/app')
  })
  it('lists the features that were kept, and no other', () => {
    expect(made('none')).toContain(`- **${FEATURES.feedback.label}**`)
    expect(made('none')).not.toContain(FEATURES.pricing.label)
  })
})

describe('the starter’s README', () => {
  it('points only at what is there', () => {
    expect(broken(readFileSync('README.md', 'utf8'))).toEqual([])
  })
  it('has the agreed sections in order', () => {
    const found = [...readFileSync('README.md', 'utf8').matchAll(/^## (.+)$/gm)].map((m) => m[1])
    expect(found).toEqual([
      'Why',
      'Quick start',
      'What it does',
      'What it will never do',
      'Measured, not felt',
      'Deploy and configure',
      'Check it',
      'Contributing',
      'Credits',
      'License',
    ])
  })
})
