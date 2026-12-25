import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-pdf.js')

test('prints a page to a PDF and fails when it runs over its pages', () => {
  const r = repo({
    'package.json': '{}',
    'two.html': '<p>one</p><p style="break-before:page">two</p>',
  })
  const real = dirname(createRequire(import.meta.url).resolve('@playwright/test/package.json'))
  mkdirSync(join(r.dir, 'node_modules/@playwright'), { recursive: true })
  symlinkSync(real, join(r.dir, 'node_modules/@playwright/test'))
  const pdf = (...args: string[]) =>
    spawnSync('node', [BIN, ...args], { cwd: r.dir, encoding: 'utf8', timeout: 60_000 })
  const out = pdf('two.html', 'out/two.pdf', '--pages', '2')
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /2 pages/)
  assert.equal(readFileSync(join(r.dir, 'out/two.pdf')).subarray(0, 4).toString(), '%PDF')
  const over = pdf('two.html', 'out/two.pdf', '--pages', '1')
  assert.equal(over.status, 1)
  assert.match(over.stderr, /2 pages, over 1/)
  assert.equal(pdf().status, 2)
})
