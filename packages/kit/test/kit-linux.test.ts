import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-linux.js')

function print(files: Record<string, string>, ...args: string[]) {
  const r = repo({
    'package.json': '{ "packageManager": "pnpm@12.3.4+sha512.abc" }',
    'node_modules/@playwright/test/package.json': '{ "version": "1.61.0" }',
    '.gitignore': 'node_modules\n',
    ...files,
  })
  const out = spawnSync('node', [BIN, '--print', ...args], { cwd: r.dir, encoding: 'utf8' })
  return { ...out, dir: r.dir, argv: out.status === 0 ? (JSON.parse(out.stdout) as string[]) : [] }
}

test('runs the command in the Playwright image of the installed version, as CI would', () => {
  const { argv, dir } = print(
    { 'site/package.json': '{}' },
    '--',
    'pnpm',
    'exec',
    'playwright',
    'test',
    '-g',
    'a b',
  )
  const line = argv.join(' ')
  assert.ok(argv.includes('mcr.microsoft.com/playwright:v1.61.0-noble'))
  assert.match(line, /--platform linux\/amd64/)
  assert.ok(argv.some((a) => a.endsWith(`${dir.split('/').pop()}:/work`)))
  // the host's binaries never meet Linux's: every package gets a volume of its own
  assert.match(line, /kit-linux-\w+-node_modules:\/work\/node_modules/)
  assert.match(line, /kit-linux-\w+-site-node_modules:\/work\/site\/node_modules/)
  const script = argv.at(-1)!
  assert.match(script, /pnpm@12\.3\.4/)
  assert.match(script, /pnpm install --frozen-lockfile/)
  assert.match(script, /'playwright' 'test' '-g' 'a b'/)
})

test('takes another platform, and needs a command and a Playwright', () => {
  assert.match(print({}, '--platform', 'linux/arm64', '--', 'true').argv.join(' '), /linux\/arm64/)
  assert.equal(print({}).status, 2)
  const none = print({ 'node_modules/@playwright/test/package.json': 'not json' }, '--', 'true')
  assert.equal(none.status, 2)
  assert.match(none.stderr, /@playwright\/test/)
})

test('leaves no empty mount points behind, and passes the exit code on', () => {
  const r = repo({
    'package.json': '{}',
    'node_modules/@playwright/test/package.json': '{ "version": "1.61.0" }',
    '.gitignore': 'node_modules\n',
    'site/package.json': '{}',
    '.data/kept': '1',
    // stands in for docker, which creates on the host every folder it mounts a volume over
    'bin/docker': '#!/bin/sh\nmkdir -p .nuxt site/node_modules\nexit 4\n',
    'bin/pnpm': '#!/bin/sh\necho 9.8.7\n',
  })
  chmodSync(join(r.dir, 'bin/docker'), 0o755)
  chmodSync(join(r.dir, 'bin/pnpm'), 0o755)
  const env = { ...process.env, PATH: `${join(r.dir, 'bin')}${delimiter}${process.env.PATH}` }
  const run = (...args: string[]) =>
    spawnSync('node', [BIN, ...args], { cwd: r.dir, env, encoding: 'utf8' })
  assert.equal(run('--', 'true').status, 4)
  assert.ok(!existsSync(join(r.dir, '.nuxt')))
  assert.ok(!existsSync(join(r.dir, 'site/node_modules')))
  assert.ok(existsSync(join(r.dir, '.data/kept')))
  // nothing pins pnpm: the one in use here goes in
  assert.match(run('--print', '--', 'true').stdout, /pnpm@9\.8\.7/)
})
