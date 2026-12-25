// Which components each browser spec ran, as recorded on the last full run. Kept inside .git: it is this machine's,
// it refreshes itself, and nothing has to be committed.
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'

import { git, gitList, gitOk } from './project.ts'

export interface Recording {
  commit: string
  /** The tree that was tested, uncommitted work included. */
  tree: string
  /** The specs the recording can be trusted for. */
  specs: string[]
  /** Component → the specs that ran it. */
  files: Record<string, string[]>
}

/** What `gstack-kit/record` writes for each test. */
interface Entry {
  file: string
  ok: boolean
  blind: boolean
  used: string[]
}

// Pages of its own are not watched, so what such a spec runs is not known.
const OWN_PAGES = /\b(?:newContext|newPage)\(/

const store = (suite: string) =>
  join(git('rev-parse', '--git-common-dir').trim(), `kit-recording-${suite}.json`)

export function load(suite: string): Recording | undefined {
  const file = store(suite)
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Recording) : undefined
}

/** Commits since the recording, or `undefined` when what it was made of is not here any more. */
export function age({ commit, tree }: Recording) {
  if (![commit, tree].every((object) => gitOk('cat-file', '-e', `${object}`))) return undefined
  return Number(git('rev-list', '--count', `${commit}..HEAD`))
}

/** Turns the entries in `dir` into a recording and keeps it. Returns how many specs it covers. */
export function save(suite: string, dir: string, tracked: string[], tree: string) {
  const root = realpathSync('.')
  const known = new Set(tracked)
  const specs = new Map<string, { ok: boolean; used: Set<string> }>()
  for (const name of readdirSync(dir)) {
    const entry = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Entry
    const spec = relative(
      root,
      existsSync(entry.file) ? realpathSync(entry.file) : resolve(entry.file),
    )
    const seen = specs.get(spec) ?? { ok: true, used: new Set<string>() }
    seen.ok &&= entry.ok && !entry.blind
    for (const source of entry.used) {
      const path = source.split('?')[0]!.replace(/^(?:\.{1,2}\/)+/, '')
      if (path.endsWith('.vue') && known.has(path)) seen.used.add(path)
    }
    specs.set(spec, seen)
  }
  const trusted = [...specs].filter(
    ([spec, { ok, used }]) =>
      ok && used.size && existsSync(spec) && !OWN_PAGES.test(readFileSync(spec, 'utf8')),
  )
  if (!trusted.length) return 0
  const files: Record<string, string[]> = {}
  for (const [spec, { used }] of trusted) for (const file of used) (files[file] ??= []).push(spec)
  const commit = git('rev-parse', 'HEAD').trim()
  const recording: Recording = {
    commit,
    tree,
    specs: trusted.map(([spec]) => spec).toSorted(),
    files,
  }
  writeFileSync(store(suite), JSON.stringify(recording))
  return trusted.length
}

/** Files that are not as they were when recorded. */
export const differing = ({ tree }: Recording) => gitList('diff', '-z', '--name-only', tree)

/** The names a template or an import may use for a component. */
function names(file: string) {
  const own = basename(file, '.vue')
  const folders = file.split('components/')[1]?.slice(0, -4).split('/') ?? [own]
  const prefixed = folders.map((part) => part[0]!.toUpperCase() + part.slice(1)).join('')
  return [...new Set([own, prefixed])]
}

/**
 * Components that started using `file` since the recording. Their recorded specs now reach `file` too, and would be
 * missed by what was recorded for it.
 */
export function newUsers({ tree }: Recording, file: string) {
  const [first, second = first] = names(file)
  const use = new RegExp(`<(?:Lazy)?(?:${first}|${second})(?![\\w-])|/${basename(file)}['"]`)
  let user = ''
  const users = new Set<string>()
  for (const line of git('diff', '-U0', tree, '--', '*.vue').split('\n')) {
    if (line.startsWith('+++ ')) user = line.slice(6)
    else if (line.startsWith('+') && use.test(line)) users.add(user)
  }
  return [...users]
}
