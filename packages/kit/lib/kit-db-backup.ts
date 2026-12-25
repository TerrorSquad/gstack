// Keeps the rows of chosen tables before something that wipes them, such as a reset, when getting them again is slow
// or costs money:
//   kit-db-backup <table...>            into backups/<time>.sql (data only)
//   kit-db-backup --restore <file.sql>  back in, in one transaction
// The local Supabase's own container is used when it runs; otherwise DATABASE_URL with pg_dump and psql.
import { spawnSync } from 'node:child_process'
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { parseArgs } from 'node:util'

import { confirmHost, hostOf, isLocal } from './confirm.ts'
import { loadProject } from './project.ts'

const { values, positionals: tables } = parseArgs({
  allowPositionals: true,
  options: { restore: { type: 'string' } },
})
const { root } = await loadProject('kit-db-backup')
function stop(why: string, code = 1): never {
  console.error(`kit-db-backup: ${why}`)
  process.exit(code)
}
if (!values.restore && !tables.length)
  stop('usage: kit-db-backup <table...>, or kit-db-backup --restore <file>', 2)

const url = process.env.DATABASE_URL || undefined
/** This project's container, by its name: the first Supabase one could be another project's. */
function container() {
  let id: string | undefined
  try {
    id = /^project_id\s*=\s*"([^"]+)"/m.exec(
      readFileSync(join(root, 'supabase/config.toml'), 'utf8'),
    )?.[1]
  } catch {
    return undefined
  }
  const running =
    spawnSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8' }).stdout ?? ''
  return running.split('\n').find((name) => name === `supabase_db_${id}`)
}
const inside = url ? undefined : container()
const target = url ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
/** `pg_dump` or `psql`, in the container or on this machine. */
const tool = (name: string, ...args: string[]): [string, string[]] =>
  inside
    ? ['docker', ['exec', '-i', inside, name, '-U', 'postgres', '-d', 'postgres', ...args]]
    : [name, [target, ...args]]

if (values.restore) {
  const sql = readFileSync(join(root, values.restore))
  const host = inside ? 'localhost' : hostOf(target)
  if (!isLocal(host)) {
    if (!process.stdin.isTTY)
      stop(`${host} is remote: run this at a terminal, where it can be confirmed`)
    if (!(await confirmHost(host, [`loads ${values.restore} into it`])))
      stop('not confirmed, nothing was loaded')
  }
  const [command, args] = tool('psql', '--single-transaction', '--quiet', '-v', 'ON_ERROR_STOP=1')
  const { status } = spawnSync(command, args, { input: sql, stdio: ['pipe', 'inherit', 'inherit'] })
  if (status !== 0) stop('nothing was loaded')
  console.log(`kit-db-backup: ${values.restore} loaded`)
} else {
  const folder = join(root, 'backups')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, '.gitignore'), '*\n')
  const file = join(folder, `${new Date().toISOString().replaceAll(':', '-').slice(0, 19)}.sql`)
  // column names in every insert, so a later column order does not matter
  const [command, args] = tool(
    'pg_dump',
    '--data-only',
    '--column-inserts',
    ...tables.map((t) => `--table=${t.includes('.') ? t : `public.${t}`}`),
  )
  const out = openSync(file, 'w')
  const { status } = spawnSync(command, args, { stdio: ['ignore', out, 'inherit'] })
  closeSync(out)
  if (status !== 0) {
    rmSync(file)
    stop(`${command} failed, nothing was saved`)
  }
  console.log(
    `kit-db-backup: ${relative(root, file)}. Back with: kit-db-backup --restore ${relative(root, file)}`,
  )
}
