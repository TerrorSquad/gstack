// Which tests can a set of changed files affect? Pure reading: no git, no running.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, matchesGlob, relative } from 'node:path'

import type { Config, Suite } from './types.ts'

import { differing, newUsers, type Recording } from './recording.ts'

const CODE = /\.(?:[cm]?[jt]sx?|vue)$/
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"\n]+)['"]/g
// import(variable) or import(`...`): what it loads cannot be read off the source.
const COMPUTED = /\bimport\s*\(\s*(?!['"\s)])/
// A test that reads files or starts programs has inputs that no import shows.
const READS_DISK = new Set(['fs', 'fs/promises', 'child_process'].flatMap((m) => [m, `node:${m}`]))
const EXTENSIONS = ['', '.ts', '.js', '.mjs', '.cjs', '.tsx', '.jsx', '.vue', '.json']

export const matches = (path: string, globs: string[] = []) =>
  globs.some((glob) => matchesGlob(path, glob))

const isFile = (path: string) => existsSync(path) && statSync(path).isFile()

/** The file an import names: a path from the root, `null` for a package, `undefined` when it cannot be found. */
function resolve(
  root: string,
  from: string,
  spec: string,
  alias: Record<string, string>,
): string | null | undefined {
  const clean = spec.split('?')[0]!
  let base: string
  if (clean.startsWith('.')) base = join(root, dirname(from), clean)
  else {
    const key = Object.keys(alias).find((a) => clean === a || clean.startsWith(`${a}/`))
    if (key) base = join(root, alias[key]!, clean.slice(key.length))
    // `#x`, `~x` and `@/x` name files of this project; without an alias for them we cannot follow.
    else return /^(?:[#~]|@\/)/.test(clean) ? undefined : null
  }
  const candidates = [
    ...EXTENSIONS.map((e) => base + e),
    ...EXTENSIONS.slice(1).map((e) => join(base, `index${e}`)),
  ]
  // TypeScript lets `./x.js` mean x.ts.
  if (base.endsWith('.js')) candidates.push(`${base.slice(0, -3)}.ts`)
  const found = candidates.find(isFile)
  return found && relative(root, found)
}

/** Everything `entry` imports, itself included; `blind` when that list cannot be trusted to be complete. */
export function reach(root: string, entry: string, alias: Record<string, string> = {}) {
  const files = new Set([entry])
  let blind = false
  // A Set grows while it is walked, so this visits what it adds.
  for (const file of files) {
    if (!CODE.test(file)) continue
    const source = readFileSync(join(root, file), 'utf8')
    if (COMPUTED.test(source)) blind = true
    for (const [, spec] of source.matchAll(IMPORT)) {
      if (READS_DISK.has(spec!)) blind = true
      const next = resolve(root, file, spec!, alias)
      if (next === undefined) blind = true
      else if (next) files.add(next)
    }
  }
  return { files, blind }
}

/**
 * What one suite has to run: `null` to skip it, `[]` to run it whole, or the test files to pass to it.
 * `tracked` is every file of the project, `changed` every file that differs from the base.
 */
export interface Picked {
  /** Test files to add to the command; none runs it as it is. */
  files: string[]
  why: string
}

export function select(asked: {
  root: string
  config: Config
  suite: Suite
  tracked: string[]
  changed: string[]
  recording?: Recording
}): Picked | null {
  const { root, config, suite, tracked, changed, recording } = asked
  if (changed.some((f) => matches(f, config.everything))) return everything(suite, tracked)
  const relevant = changed.filter(
    (f) => !matches(f, config.ignore) && (!suite.when || matches(f, suite.when)),
  )
  if (suite.when && !relevant.length) return null
  if (!suite.tests) return relevant.length ? { files: [], why: 'all' } : null

  const tests = tracked.filter((f) => matches(f, suite.tests))
  const pick = new Set(changed.filter((f) => tests.includes(f)))

  if (!suite.map && !suite.record) {
    for (const test of tests) {
      const { files, blind } = reach(root, test, config.alias)
      if ((blind && changed.length) || changed.some((f) => files.has(f))) pick.add(test)
    }
  } else {
    // A test file of another suite says nothing about this one.
    const theirs = config.suites!.filter((s) => s !== suite).flatMap((s) => s.tests ?? [])
    const add = (specs: string[] = []) =>
      specs.filter((spec) => tests.includes(spec)).forEach((s) => pick.add(s))
    const sources = relevant.filter((f) => !tests.includes(f) && !matches(f, theirs))
    for (const file of sources) {
      const rules = (suite.map ?? []).filter(([glob]) => matchesGlob(file, glob))
      const recorded = recording?.files[file]
      if (!rules.length && !recorded) {
        return {
          files: [],
          why: `all: ${file} is not in the ${suite.record ? 'recording' : 'map'}`,
        }
      }
      for (const [, specs] of rules) for (const spec of specs) pick.add(spec)
      add(recorded)
      if (recorded) for (const user of newUsers(recording!, file)) add(recording!.files[user])
    }
    // What the recording does not cover, or covered in another form, always runs.
    if (recording && sources.length) {
      add(tests.filter((spec) => !recording.specs.includes(spec)))
      add(differing(recording))
    }
  }
  if (!pick.size) return null
  const files = [...pick].toSorted()
  return { files, why: `${files.length} of ${tests.length} test files` }
}

/** The whole suite. An import-picked suite gets its files by name, since its command may name none. */
export function everything(suite: Suite, tracked: string[]): Picked {
  const files =
    suite.tests && !suite.map && !suite.record
      ? tracked.filter((f) => matches(f, suite.tests)).toSorted()
      : []
  return { files, why: 'all' }
}
