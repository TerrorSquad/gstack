// One SQL file against DATABASE_URL, in a transaction that rolls back on error.
//   kit-sql [--env-file .env.prod] change.sql
// A database that is not on this machine has to be confirmed by typing its host, at a terminal.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { confirmHost, hostOf, isLocal } from './confirm.ts'

const { values: opt, positionals } = parseArgs({
  options: { 'env-file': { type: 'string' } },
  allowPositionals: true,
})
const stop = (text: string, code = 1): never => {
  console.error(`kit-sql: ${text}`)
  process.exit(code)
}

const [file] = positionals
if (!file || positionals.length > 1) stop('usage: kit-sql [--env-file <file>] <file.sql>', 2)
if (opt['env-file']) process.loadEnvFile(opt['env-file'])
const connectionString = process.env.DATABASE_URL
if (!connectionString) stop('DATABASE_URL is not set', 2)

const host = hostOf(connectionString!)
const sql = readFileSync(file!, 'utf8')
if (!isLocal(host)) {
  if (!process.stdin.isTTY)
    stop(`${host} is remote: run this at a terminal, where it can be confirmed`)
  if (!(await confirmHost(host, [`runs ${file}`]))) stop('not confirmed, nothing was run')
}

interface Result {
  rows: unknown[]
}
interface Client {
  connect(): Promise<void>
  query(sql: string): Promise<Result | Result[]>
  end(): Promise<void>
}
// The project's own `pg`.
const require = createRequire(join(process.cwd(), 'package.json'))
const { Client } = require('pg') as { Client: new (options: object) => Client }
// TLS with a checked certificate off this machine; `sslmode` in the address says otherwise.
const client = new Client({ connectionString, ssl: isLocal(host) ? undefined : true })

await client.connect()
try {
  await client.query('begin')
  const result = await client.query(sql)
  // A file of several statements answers with a list; the last one's rows are what psql would show.
  const last = Array.isArray(result) ? result.at(-1) : result
  if (last?.rows.length) console.table(last.rows)
  await client.query('commit')
  console.log(`Applied ${file} to ${host}`)
} catch (error) {
  await client.query('rollback')
  console.error(`Rolled back, ${file} was not applied to ${host}: ${(error as Error).message}`)
  process.exitCode = 1
} finally {
  await client.end()
}
