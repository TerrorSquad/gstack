import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'

import { repo } from './repo.ts'

const bin = (name: string) => join(import.meta.dirname, `../bin/${name}.js`)

/** A project whose `pnpm` and `docker` are scripts that note what they were asked. */
function project(tools: Record<string, string>, files: Record<string, string> = {}) {
  const r = repo({
    'kit.config.mjs': 'export default {}\n',
    'supabase/config.toml': 'project_id = "demo"\n',
    '.gitignore': 'bin\ncalls\n',
    ...files,
  })
  for (const [name, script] of Object.entries(tools)) {
    r.write(`bin/${name}`, `#!/bin/sh\necho "${name} $*" >> calls\n${script}\n`)
    chmodSync(join(r.dir, 'bin', name), 0o755)
  }
  const env = {
    ...process.env,
    PATH: `${join(r.dir, 'bin')}${delimiter}${process.env.PATH}`,
    DATABASE_URL: '',
  }
  const run = (name: string, args: string[], more: Record<string, string> = {}) =>
    spawnSync('node', [bin(name), ...args], {
      cwd: r.dir,
      env: { ...env, ...more },
      encoding: 'utf8',
    })
  const read = (path: string) => readFileSync(join(r.dir, path), 'utf8')
  return { r, run, read }
}

const types = (...tables: string[]) =>
  `export type Database = {\n${tables.map((t) => `      ${t}: {\n        Row: {}\n`).join('')}}\n`
const OUT = 'shared/types/database.types.ts'
const gen = (text: string) => `cat <<'X'\n${text}X`

test('db types: written from the local database, and staged by the hook', () => {
  const p = project({ pnpm: gen(types('a', 'b', 'c')) })
  assert.equal(p.run('kit-db-types', ['--hook']).status, 0)
  assert.equal(p.read(OUT), types('a', 'b', 'c'))
  assert.match(p.r.git('diff', '--cached', '--name-only'), /database\.types\.ts/)
  assert.match(p.read('calls'), /supabase gen types typescript --local --schema public/)
})

test('db types: a failure or another project’s database leaves the file alone', () => {
  const down = project({ pnpm: 'exit 1' }, { [OUT]: types('a', 'b', 'c') })
  assert.equal(down.run('kit-db-types', []).status, 1)
  const hook = down.run('kit-db-types', ['--hook'])
  assert.equal(hook.status, 0)
  assert.match(hook.stderr, /could not/)
  assert.equal(down.read(OUT), types('a', 'b', 'c'))
  const other = project({ pnpm: gen(types('x', 'y')) }, { [OUT]: types('a', 'b', 'c') })
  const out = other.run('kit-db-types', [])
  assert.equal(out.status, 1)
  assert.match(out.stderr, /0 of this project's 3 tables/)
  assert.equal(other.read(OUT), types('a', 'b', 'c'))
})

const DOCKER = `case "$*" in
  ps*) echo supabase_db_other; echo supabase_db_demo ;;
  *pg_dump*) echo "insert into notes values (1);" ;;
  *psql*) cat > restored ;;
esac`

test('db backup: this project’s own container, data only, and back again', () => {
  const p = project({ docker: DOCKER })
  const out = p.run('kit-db-backup', ['notes', 'auth.users'])
  assert.equal(out.status, 0, out.stderr)
  const file = readdirSync(join(p.r.dir, 'backups')).find((f) => f.endsWith('.sql'))
  assert.equal(p.read(`backups/${file}`), 'insert into notes values (1);\n')
  assert.match(
    p.read('calls'),
    /exec -i supabase_db_demo pg_dump .*--data-only .*--table=public\.notes --table=auth\.users/,
  )
  assert.equal(p.r.git('status', '--porcelain'), '')
  assert.equal(p.run('kit-db-backup', ['--restore', `backups/${file}`]).status, 0)
  assert.equal(p.read('restored'), 'insert into notes values (1);\n')
  assert.match(p.read('calls'), /psql .*--single-transaction/)
  assert.equal(p.run('kit-db-backup', []).status, 2)
})

test('db backup: a restore into a database elsewhere needs a person at a terminal', () => {
  const p = project({ psql: 'cat > restored' }, { 'b.sql': 'select 1;' })
  const out = p.run('kit-db-backup', ['--restore', 'b.sql'], {
    DATABASE_URL: 'postgresql://u:p@db.example.com/x',
  })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /db\.example\.com is remote/)
  assert.ok(!existsSync(join(p.r.dir, 'restored')))
})
