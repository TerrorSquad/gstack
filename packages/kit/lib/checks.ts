// The checks `kit-check` can run. Each takes (context, options) and returns what is wrong, one line each.
// Several were written after the mistake they catch had happened once; the comment says which.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import type { Checks } from './types.ts'

import { matches } from './affected.ts'

export interface Context {
  root: string
  /** Every file of the project, from the root. */
  files: string[]
  fix?: boolean
  read(path: string): string
  exists(path: string): boolean
  git(...args: string[]): string
  gitOk(...args: string[]): boolean
  note(text: string): void
}

const SOURCE = '{app,layers}/**/*.{vue,ts}'
const TESTS = '**/*.test.ts'

const list = (value?: string | string[]) => [value ?? []].flat()

/** The project's files that match `files` and not `except`. */
const pick = (ctx: Context, files: string | string[], except?: string | string[]) =>
  ctx.files.filter((f) => matches(f, list(files)) && !matches(f, list(except)))

/** `path:line` of every line in `paths` that `test` likes. */
function lines(ctx: Context, paths: string[], test: (line: string) => boolean) {
  const found: [at: string, line: string][] = []
  for (const path of paths) {
    ctx
      .read(path)
      .split('\n')
      .forEach((line, i) => test(line) && found.push([`${path}:${i + 1}`, line.trim()]))
  }
  return found
}

// A `g` flag would make `test` remember where it was in the last line.
const once = (pattern: RegExp) => new RegExp(pattern.source, pattern.flags.replace('g', ''))

/**
 * What the migrations, read in order, leave open. Read from their text, not from a database: a change made by hand
 * there does not show.
 */
function holes(migrations: string[][], allow: string[]) {
  const name = (word: string) =>
    word
      .replaceAll('"', '')
      .replace(/^public\./i, '')
      .toLowerCase()
  const functions = new Map<string, [path: string, body: string]>()
  const privileged = new Map<string, [path: string, column: string]>()
  const writable = new Set<string>()
  const revoked = new Set<string>()
  const found: string[] = []
  const PRIVILEGE = /[(,]\s*"?(role|is_admin|is_staff|is_superuser)"?\s/i
  const TRUSTED =
    /user_metadata[^;]{0,40}?->>?\s*'(tenant_id|org_id|organisation_id|organization_id|role|is_admin)'/i

  for (const [path, raw] of migrations as [string, string][]) {
    let sql = raw.replace(/\/\*[\s\S]*?\*\/|--.*$/gm, '')
    // function bodies hold their own semicolons: take them out first
    sql = sql.replace(
      /create\s+(?:or\s+replace\s+)?function\s+([\w."]+)[\s\S]*?\bas\s+(\$\w*\$)([\s\S]*?)\2[^;]*;/gi,
      (_, fn: string, _quote, body: string) => (functions.set(name(fn), [path, body]), ''),
    )
    for (const statement of sql.split(';').map((s) => s.trim())) {
      let m
      if (
        (m = /^create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."]+)\s*(\([\s\S]*)/i.exec(statement))
      ) {
        const column = PRIVILEGE.exec(m[2]!)?.[1]
        if (column) privileged.set(name(m[1]!), [path, column])
      } else if (
        (m =
          /^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?([\w."]+)\s+add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?"?(role|is_admin|is_staff|is_superuser)"?\s/i.exec(
            statement,
          ))
      ) {
        privileged.set(name(m[1]!), [path, m[2]!])
      } else if (
        (m = /^create\s+policy\s+("[^"]*"|\w+)\s+on\s+([\w."]+)([\s\S]*)/i.exec(statement))
      ) {
        const [, policy, table, rest] = m as unknown as [string, string, string, string]
        // Without a `for`, a policy covers updates too; a restrictive one only takes away. It is a person's own role
        // that matters: a rule about their own row, or any rule on the table of people.
        const updates =
          !/\bfor\s+(select|insert|delete)\b|\bas\s+restrictive\b|\bto\s+service_role\b/i.test(rest)
        if (
          updates &&
          (/auth\.uid\(\)/i.test(rest) || /^(profiles?|users?|members?)$/.test(name(table)))
        )
          writable.add(name(table))
        if (TRUSTED.test(rest))
          found.push(
            `${path}: policy ${policy} believes user_metadata, which users write about themselves`,
          )
      } else if (
        (m =
          /^revoke\s+[^;]*?\b(?:update|all)\b[^;]*?\bon\s+(?:table\s+)?([\w."]+)\s+from\s+[^;]*\bauthenticated\b/i.exec(
            statement,
          ))
      ) {
        revoked.add(name(m[1]!))
      }
    }
  }
  for (const [table, [path, column]] of privileged)
    if (writable.has(table) && !revoked.has(table) && !allow.includes(table))
      found.push(
        `${path}: ${table} has a \`${column}\` column and users may update rows, so also that column: ` +
          `revoke update on ${table} from authenticated, then grant update on the columns they may change`,
      )
  for (const [fn, [path, body]] of functions) {
    const trusted =
      /raw_user_meta_data\s*->>?\s*'(tenant_id|org_id|organisation_id|organization_id|role|is_admin)'/i.exec(
        body,
      )
    if (trusted)
      found.push(
        `${path}: ${fn}() takes ${trusted[1]} from sign-up data, which whoever signs up writes`,
      )
  }
  return found
}

/** Leaf keys of a locale, nested ones joined with dots. */
export function flatten(value: object, prefix = '', out: Record<string, unknown> = {}) {
  for (const [key, v] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, path, out)
    else out[path] = v
  }
  return out
}

// The little of Vue's template tree that is read here.
interface Node {
  type: number
  content: string
  loc: { source: string }
  children?: Node[]
}

/** `parse` from the project's own vue/compiler-sfc. */
type Parse = (
  source: string,
  options?: object,
) => {
  errors: { message: string; loc?: { start: { line: number } } }[]
  descriptor: { template: { ast?: unknown } | null }
}

/** Whitespace-only gaps between two elements, by whether they hold a line break. */
function gaps(parse: Parse, source: string) {
  const count = { space: 0, newline: 0 }
  const walk = (node: Node) => {
    const children = node.children ?? []
    for (let i = 1; i + 1 < children.length; i++) {
      const [before, gap, after] = [children[i - 1]!, children[i]!, children[i + 1]!]
      // 1 is an element, 2 is text.
      if (gap.type === 2 && !gap.content.trim() && before.type === 1 && after.type === 1) {
        count[gap.loc.source.includes('\n') ? 'newline' : 'space']++
      }
    }
    children.forEach(walk)
  }
  const ast = parse(source, { templateParseOptions: { whitespace: 'preserve' } }).descriptor
    .template?.ast
  if (ast) walk(ast as unknown as Node)
  return count
}

type Missing = { path: string; language: string; file: string; line: number }

type Options<K extends keyof Checks> = Exclude<NonNullable<Checks[K]>, true>

export const checks: { [K in keyof Checks]-?: (ctx: Context, options: Options<K>) => string[] } = {
  // Rules of one project, written in its kit.config.mjs.
  forbid(ctx, rules) {
    return rules.flatMap(({ files, except, pattern, why }) => {
      const paths = pick(ctx, files, except)
      if (!pattern) return paths.map((p) => `${p}: ${why}`)
      const test = once(pattern)
      return lines(ctx, paths, (line) => test.test(line)).map(([at]) => `${at}: ${why}`)
    })
  },

  require(ctx, rules) {
    return rules
      .filter(
        ({ file, pattern }) => !ctx.files.includes(file) || !once(pattern).test(ctx.read(file)),
      )
      .map(({ file, why }) => `${file}: ${why}`)
  },

  // `vercel link` appended `.env*` to .gitignore, which would have untracked .env.example.
  envExample(ctx) {
    return ctx.gitOk('check-ignore', '-q', '--no-index', '.env.example')
      ? ['.gitignore ignores .env.example (a broad `.env*` line?)']
      : []
  },

  // Deploys from a machine upload the working tree: local env files must never go with it.
  ignoreFile(ctx, { file = '.vercelignore', lines: needed = ['.env*'] }) {
    const have = ctx.files.includes(file) ? ctx.read(file).split('\n') : []
    return needed.filter((line) => !have.includes(line)).map((line) => `${file} must list ${line}`)
  },

  // A migration dated before an applied one is refused by the database tool, and production stops there.
  migrationOrder(ctx, { dir = 'supabase/migrations' }) {
    if (!ctx.gitOk('rev-parse', '-q', '--verify', 'HEAD')) return []
    const names = (...args: string[]) =>
      ctx
        .git(...args)
        .split('\n')
        .filter(Boolean)
    const latest = names('ls-tree', '--name-only', 'HEAD', `${dir}/`).toSorted().at(-1) ?? ''
    return names('diff', '--cached', '--name-only', '--diff-filter=A', '--', `${dir}/`)
      .filter((m) => m < latest)
      .map((m) => `${m}: dated before ${latest}; rename it to a later timestamp`)
  },

  // Two holes found in projects made from a template that had since closed them: a fix in a template reaches nobody.
  supabaseHoles(ctx, { dir = 'supabase/migrations', allow = [] }) {
    return holes(
      pick(ctx, `${dir}/*.sql`)
        .toSorted()
        .map((path) => [path, ctx.read(path)]),
      list(allow),
    )
  },

  // Masked keys went to the host as placeholders and every database call failed.
  apiKeysReveal(ctx, { files = 'scripts/**/*.{ts,js,mjs}' }) {
    return pick(ctx, files)
      .filter((p) => ctx.read(p).includes("'api-keys'") && !ctx.read(p).includes("'--reveal'"))
      .map((p) => `${p}: supabase projects api-keys needs --reveal (secret keys come back masked)`)
  },

  i18n(ctx, { dir = 'i18n/locales', reference = 'en' }) {
    const found: string[] = []
    const locales = new Map<string, string[]>()
    for (const path of pick(ctx, `${dir}/*.json`)) {
      const raw = ctx.read(path)
      let data
      try {
        data = JSON.parse(raw)
      } catch (error) {
        found.push(`${path}: invalid JSON: ${(error as Error).message}`)
        continue
      }
      const flat = flatten(data)
      locales.set(path, Object.keys(flat))
      // JSON.parse keeps the last of two equal keys and says nothing. Readable from the text only in a flat file.
      if (Object.values(data).every((v) => typeof v !== 'object')) {
        const keys = [...raw.matchAll(/^\s*"((?:[^"\\]|\\.)+)"\s*:/gm)].map((m) => m[1])
        const twice = keys.filter((k, i) => keys.indexOf(k) !== i)
        if (twice.length) found.push(`${path}: duplicate key(s): ${twice.join(', ')}`)
      }
      // A message that looks like HTML makes vue-i18n refuse the whole file: every page showed raw keys.
      for (const [key, value] of Object.entries(flat)) {
        if (typeof value === 'string' && /<\/?[a-zA-Z][^>]*>/.test(value)) {
          found.push(`${path} ${key}: looks like HTML, vue-i18n rejects the file`)
        }
      }
    }
    const main = `${dir}/${reference}.json`
    if (!ctx.files.includes(main)) return [...found, `${main}: the reference locale is not there`]
    const wanted = locales.get(main)
    if (!wanted) return found
    for (const [path, keys] of locales) {
      const missing = wanted.filter((k) => !keys.includes(k))
      const extra = keys.filter((k) => !wanted.includes(k))
      if (missing.length) found.push(`${path}: missing: ${missing.join(', ')}`)
      if (extra.length) found.push(`${path}: not in ${reference}.json: ${extra.join(', ')}`)
    }
    return found
  },

  // Uses the project's own vue-i18n-extract. Unused keys are not reported: keys built at run time look unused.
  i18nKeys(ctx, { sources = './{app,layers}/**/*.{vue,ts}', locales = './i18n/locales/*.json' }) {
    const require = createRequire(join(ctx.root, 'package.json'))
    let pkg
    try {
      pkg = join(ctx.root, 'node_modules/vue-i18n-extract/package.json')
      if (!ctx.exists(pkg)) pkg = require.resolve('vue-i18n-extract/package.json')
    } catch {
      return ['i18nKeys needs vue-i18n-extract: add it to devDependencies']
    }
    const { bin } = JSON.parse(readFileSync(pkg, 'utf8'))
    const cli = join(
      dirname(pkg),
      typeof bin === 'string' ? bin : (Object.values(bin)[0] as string),
    )
    const dir = mkdtempSync(join(tmpdir(), 'kit-i18n-'))
    const report = join(dir, 'report.json')
    const run = spawnSync(
      'node',
      [cli, 'report', '--vueFiles', sources, '--languageFiles', locales, '--output', report],
      { cwd: ctx.root, encoding: 'utf8' },
    )
    try {
      if (run.status !== 0) return [`vue-i18n-extract failed: ${run.stderr.trim()}`]
      return JSON.parse(readFileSync(report, 'utf8'))
        .missingKeys.filter((k: Missing) => !k.path.includes('${'))
        .map(
          (k: Missing) => `'${k.path}' is used but missing from ${k.language}: ${k.file}:${k.line}`,
        )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  },

  // The i18n bundler rewrites every import of a locale file into compiled messages: pages answered 500.
  // Server code is bundled apart and is left alone.
  localeImports(ctx, { files = SOURCE, except = [TESTS, '**/server/**'] }) {
    const paths = pick(ctx, files, except)
    const test = /from ['"][^'"]*i18n\/locales\/[^'"]+\.json/
    return lines(ctx, paths, (line) => test.test(line)).map(
      ([at]) => `${at}: imports a locale file; read translations through useI18n()`,
    )
  },

  // Plain 'sr' is Serbian Cyrillic to Intl: month names came out in Cyrillic on a Latin page.
  intlLocale(ctx, { files = SOURCE, except = [TESTS, '**/formatNumber.ts'] }) {
    const call = /Intl\.\w+\(|toLocale(Date|Time)?String\(|format(Money|Number|Percent|Currency)\(/
    const code = /(?<![\w.])locale(\.value)?\b(?!\w)/
    const test = (line: string) =>
      call.test(line) && code.test(line) && !line.includes('intlLocale(')
    return lines(ctx, pick(ctx, files, except), test).map(
      ([at]) => `${at}: pass intlLocale(locale) to Intl, not the i18n code`,
    )
  },

  // In a Nuxt layer `~` and `@` mean the root app, not the layer.
  layerImports(ctx, { files = 'layers/**/*.{vue,ts}' }) {
    const test = (line: string) =>
      !/^\s*(\*|\/\/)/.test(line) && /(?:from|import)\s*\(?\s*['"][~@]\//.test(line)
    return lines(ctx, pick(ctx, files), test).map(
      ([at, line]) => `${at}: ${line} reaches into the root app; use auto-imports or #shared`,
    )
  },

  // Without an id of its own, a control under <UFormField> loses its label in the production build.
  formFieldIds(
    ctx,
    {
      files = '**/*.vue',
      controls = ['UInput', 'UTextarea', 'USelect', 'USelectMenu', 'UInputNumber'],
    },
  ) {
    const tags = new RegExp(`<(?:${controls.join('|')})\\b[^>]*>`, 'g')
    const found: string[] = []
    for (const path of pick(ctx, files)) {
      const source = ctx.read(path)
      // The whole source: <UFormField><UInput /></UFormField> on one line is ordinary.
      for (const field of source.matchAll(/<UFormField\b[\s\S]*?<\/UFormField>/g)) {
        for (const [tag] of field[0].matchAll(tags)) {
          if (/\s(?::id=|id=")/.test(tag)) continue
          const line = source.slice(0, field.index).split('\n').length
          found.push(`${path}:${line}: a control inside <UFormField> needs an id`)
        }
      }
    }
    return found
  },

  // A template the formatter broke, or a space it moved onto its own line, which Vue then drops.
  vueTemplates(ctx, { files = '**/*.vue' }) {
    const { parse } = createRequire(join(ctx.root, 'package.json'))('vue/compiler-sfc') as {
      parse: Parse
    }
    const found = pick(ctx, files).flatMap((path) =>
      parse(ctx.read(path), { filename: path }).errors.map(
        (e) => `${path}:${e.loc?.start.line ?? ''}: ${e.message}`,
      ),
    )
    const staged = ctx.git('diff', '--cached', '--name-only', '--diff-filter=M', '--', '*.vue')
    for (const path of staged.split('\n').filter((p) => p && matches(p, list(files)))) {
      const before = gaps(parse, ctx.git('show', `HEAD:${path}`))
      const after = gaps(parse, ctx.git('show', `:${path}`))
      if (after.space < before.space && after.newline > before.newline) {
        found.push(
          `${path}: a space between two elements went onto its own line, and Vue drops it there`,
        )
      }
    }
    return found
  },

  // A spec that no project's testMatch matches is never collected, and nothing says so.
  e2eProjects(ctx, { configs = ['playwright.config.ts'], files = 'e2e/**/*.spec.ts', except }) {
    // Read from the text: importing a config runs it, and some projects exist only under an env variable.
    const patterns = configs
      .filter((c) => ctx.files.includes(c))
      .flatMap((c) => Array.from(ctx.read(c).matchAll(/testMatch:\s*\/(.+?)\/[a-z]*\s*[,}\n]/g)))
      .map((m) => new RegExp(m[1]))
    if (!patterns.length) return [`no \`testMatch: /regex/\` found in ${configs.join(', ')}`]
    const specs = pick(ctx, files, except)
    if (!specs.length) return [`no spec matches ${files}`]
    return specs
      .filter((spec) => !patterns.some((re) => re.test(spec)))
      .map((spec) => `${spec}: matches no project's testMatch, so it never runs`)
  },

  // Personal details keep reappearing in places nobody thought to search. The words stay out of git.
  pii(ctx, { words = '.pii', allow = [] }) {
    if (!ctx.exists(join(ctx.root, words))) {
      ctx.note(`pii: no ${words} here, nothing to look for`)
      return []
    }
    if (ctx.files.includes(words))
      return [`${words} holds the words to hide, so it must be ignored by git`]
    const patterns = readFileSync(join(ctx.root, words), 'utf8')
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'))
      .map((l) => new RegExp(l.trim(), 'i'))
    const paths = ctx.files.filter((f) => !matches(f, list(allow)) && !ctx.read(f).includes('\0'))
    return lines(ctx, paths, (line) => patterns.some((p) => p.test(line))).map(
      ([at]) => `${at}: personal detail`,
    )
  },

  // The spaced em dash in copy. A lone dash, the usual empty value, stays.
  emDash(
    ctx,
    { files = '{app,layers,server,shared,i18n}/**/*.{vue,ts,json}', except = '**/*.types.ts' },
  ) {
    const found: string[] = []
    for (const path of pick(ctx, files, except)) {
      const text = ctx.read(path)
      if (!text.includes(' \u2014 ')) continue
      if (ctx.fix) writeFileSync(join(ctx.root, path), text.replaceAll(' \u2014 ', ' - '))
      else found.push(`${path}: em dash used as a pause (kit-check emDash --fix)`)
    }
    return found
  },

  // A merge commit that repeats its branch's subject makes release-please log the change twice.
  changelogDupes(ctx, { file = 'CHANGELOG.md' }) {
    if (!ctx.files.includes(file)) return []
    const all = ctx.read(file).split('\n')
    const groups = new Map<string, { i: number; sha?: string }[]>()
    let heading = ''
    all.forEach((line, i) => {
      if (line.startsWith('##')) heading = line.trim()
      if (!line.startsWith('* ')) return
      // The same subject under two headings is meant: a breaking change is listed twice.
      const key = `${heading} ${line.replace(/ \(\[(#|[0-9a-f]{7}).*$/, '')}`
      groups.set(key, [
        ...(groups.get(key) ?? []),
        { i, sha: line.match(/\/commit\/([0-9a-f]{40})/)?.[1] },
      ])
    })
    const parents = (sha: string) =>
      ctx.gitOk('cat-file', '-e', `${sha}^{commit}`) ? ctx.git('log', '-1', '--format=%p', sha) : ''
    const drop = [...groups.values()]
      .filter((entries) => entries.length > 1)
      .flat()
      .filter((e) => e.sha && parents(e.sha).trim().includes(' '))
      .map((e) => e.i)
    if (ctx.fix && drop.length) {
      writeFileSync(join(ctx.root, file), all.filter((_, i) => !drop.includes(i)).join('\n'))
      return []
    }
    return drop.map(
      (i) => `${file}:${i + 1}: repeated by a merge commit (kit-check changelogDupes --fix)`,
    )
  },
}
