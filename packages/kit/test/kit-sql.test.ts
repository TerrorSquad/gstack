import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'

import { confirmHost, hostOf, isLocal } from '../lib/confirm.ts'
import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-sql.js')

// Stands in for the project's `pg`: notes how it was called and what it was asked to run.
const PG = `const { appendFileSync } = require('node:fs')
const log = (text) => appendFileSync('pg.log', text + '\\n')
exports.Client = class {
  constructor(options) { log('ssl ' + options.ssl) }
  async connect() {}
  async query(sql) {
    log(sql.trim())
    if (sql.includes('broken')) throw new Error('syntax error')
    return [{ rows: [] }, { rows: [{ answer: 42 }] }]
  }
  async end() { log('end') }
}
`

function sql(text: string, url?: string, ...args: string[]) {
  const r = repo({
    'node_modules/pg/index.js': PG,
    'change.sql': text,
    '.env.other': 'DATABASE_URL=postgres://u:p@db.example.com:5432/app\n',
  })
  const out = spawnSync('node', [BIN, ...args, 'change.sql'], {
    cwd: r.dir,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, ...(url ? { DATABASE_URL: url } : {}) },
  })
  const log = join(r.dir, 'pg.log')
  const ran = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
  return { code: out.status, out: out.stdout + out.stderr, ran }
}

const LOCAL = 'postgres://postgres:postgres@127.0.0.1:54322/postgres'

test('runs the file in a transaction and shows the last rows', () => {
  const out = sql('select 42 as answer', LOCAL)
  assert.equal(out.code, 0, out.out)
  assert.deepEqual(out.ran, ['ssl undefined', 'begin', 'select 42 as answer', 'commit', 'end'])
  assert.match(out.out, /42/)
  assert.match(out.out, /Applied change\.sql to 127\.0\.0\.1/)
})

test('an error rolls back', () => {
  const out = sql('broken', LOCAL)
  assert.equal(out.code, 1)
  assert.deepEqual(out.ran.slice(1), ['begin', 'broken', 'rollback', 'end'])
  assert.match(out.out, /Rolled back.*syntax error/)
})

test('a remote database is not touched without a person to confirm it', () => {
  const out = sql('drop table x', 'postgres://u:secret@db.example.com/app')
  assert.equal(out.code, 1)
  assert.deepEqual(out.ran, [])
  assert.match(out.out, /db\.example\.com/)
  assert.doesNotMatch(out.out, /secret/)
})

test('--env-file says which database, and no address at all is an error', () => {
  assert.match(sql('select 1', undefined, '--env-file', '.env.other').out, /db\.example\.com/)
  const none = sql('select 1')
  assert.equal(none.code, 2)
  assert.match(none.out, /DATABASE_URL/)
})

test('the host is the one that will be connected to', () => {
  assert.equal(hostOf('postgres://u:p@localhost/db?host=prod.example.com'), 'prod.example.com')
  assert.equal(hostOf('postgres://u:p%40ss@db.example.com:6543/db'), 'db.example.com:6543')
  assert.equal(hostOf('postgres:///db', { PGHOST: 'prod.example.com' }), 'prod.example.com')
  assert.equal(hostOf('postgres:///db', {}), 'localhost')
  for (const local of ['localhost', '127.0.0.1:54322', '[::1]:5432', '/var/run/postgresql']) {
    assert.equal(isLocal(local), true, local)
  }
  for (const remote of ['db.example.com', 'localhost.example.com', '127.0.0.1.example.com']) {
    assert.equal(isLocal(remote), false, remote)
  }
})

test('confirming takes the host typed exactly', async () => {
  for (const [typed, ok] of [
    ['db.example.com', true],
    ['yes', false],
    ['', false],
  ] as const) {
    const input = new PassThrough()
    const output = new PassThrough()
    const answer = confirmHost('db.example.com', ['drops a table'], { input, output })
    input.end(`${typed}\n`)
    assert.equal(await answer, ok, typed)
  }
})
