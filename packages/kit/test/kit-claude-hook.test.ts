import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-claude-hook.js')

/** What the hook says to Claude Code about a shell command: 2 refuses it, 0 lets it run. */
function ask(command: string, files: Record<string, string> = { 'pnpm-lock.yaml': '' }) {
  const { dir } = repo(files)
  return spawnSync('node', [BIN], {
    input: JSON.stringify({ cwd: dir, tool_input: { command } }),
    encoding: 'utf8',
  })
}

test('refuses npm and npx where pnpm is used, however they are reached', () => {
  for (const command of [
    'npm i x',
    'cd a && npx tsc',
    'true; npm run b',
    'x | npx y',
    '(npm ci)',
    'CI=1 npm test',
  ]) {
    const out = ask(command)
    assert.equal(out.status, 2, command)
    assert.match(out.stderr, /pnpm/)
  }
  for (const command of ['pnpm i', 'grep -r "npm" .', 'ls node_modules/.bin/npm', 'echo use npx'])
    assert.equal(ask(command).status, 0, command)
  // a project on npm keeps npm
  assert.equal(ask('npm i', { 'package-lock.json': '{}' }).status, 0)
  assert.equal(spawnSync('node', [BIN], { input: 'not json' }).status, 0)
})

test('refuses to wipe the database while browser tests are using it', async () => {
  assert.equal(ask('pnpm db:reset').status, 0)
  // looks like a Playwright run to the process list
  const run = spawn('node', [
    '-e',
    'setTimeout(() => {}, 20000)',
    'node_modules/playwright/cli.js',
    'test',
  ])
  after(() => run.kill())
  await sleep(300)
  for (const command of [
    'pnpm db:reset',
    'pnpm supabase db reset',
    'supabase test db',
    'pnpm seed',
  ]) {
    const out = ask(command)
    assert.equal(out.status, 2, command)
    assert.match(out.stderr, /Playwright/)
  }
  assert.equal(ask('pnpm test').status, 0)
  assert.equal(ask('git commit -m "docs: db reset"').status, 0)
})

test('another project’s browser tests do not count; this one’s do', async () => {
  const { dir } = repo({ 'pnpm-lock.yaml': '' })
  const reset = () =>
    spawnSync('node', [BIN], {
      input: JSON.stringify({ tool_input: { command: 'pnpm db:reset' } }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
    }).status
  const playwright = async (from: string) => {
    const run = spawn('node', [
      '-e',
      'setTimeout(() => {}, 20000)',
      `${from}/node_modules/playwright/cli.js`,
      'test',
    ])
    after(() => run.kill())
    await sleep(300)
    return run
  }
  const other = await playwright('/somewhere/else')
  assert.equal(reset(), 0)
  other.kill()
  await playwright(dir)
  assert.equal(reset(), 2)
})
