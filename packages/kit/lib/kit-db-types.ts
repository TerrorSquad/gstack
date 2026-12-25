// The typed database client, from the local Supabase: `kit-db-types`, or `kit-db-types --hook` when a migration is
// staged, which also stages the file and only warns when it cannot (a commit is never blocked by it).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { loadProject } from './project.ts'

const hook = process.argv.includes('--hook')
const { root, config } = await loadProject('kit-db-types')
const out = config.dbTypes ?? 'shared/types/database.types.ts'
const file = join(root, out)

function stop(why: string): never {
  console.warn(`kit-db-types: ${why}`)
  if (hook)
    console.warn(
      'Apply the migration locally and run kit-db-types before pushing, or typecheck fails.',
    )
  process.exit(hook ? 0 : 1)
}
// table names in a generated file, in either key style, each followed by its Row
const tables = (text: string) =>
  new Set([...text.matchAll(/"?([a-z_]\w*)"?: \{\s*\n\s+Row: /g)].map((m) => m[1]))

// Read into memory first: a shell's `>` empties the file before the command has run.
let types = ''
try {
  types = execFileSync(
    'pnpm',
    ['exec', 'supabase', 'gen', 'types', 'typescript', '--local', '--schema', 'public'],
    {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  )
} catch {
  stop(`${out} could not be generated: is the local Supabase running (supabase start)?`)
}
if (!types.includes('export type Database'))
  stop(`${out} not written: unexpected output from supabase gen types`)

// Another project's Supabase on the same port answered once, and its schema was committed as ours.
const before = existsSync(file) ? tables(readFileSync(file, 'utf8')) : new Set<string>()
const after = tables(types)
const kept = [...before].filter((t) => after.has(t)).length
if (before.size >= 3 && kept < before.size / 2)
  stop(
    `${out} not written: the local database has ${kept} of this project's ${before.size} tables. ` +
      `Another project's Supabase on that port? (A real mass drop: delete the file first.)`,
  )

mkdirSync(dirname(file), { recursive: true })
writeFileSync(file, types)
if (hook) execFileSync('git', ['add', out], { cwd: root })
console.log(`kit-db-types: wrote ${out}`)
