import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { test } from 'node:test'

test('loading the package as a project does says nothing on stderr', () => {
  const out = spawnSync('node', ['-e', `import('${join(import.meta.dirname, '../tmp.js')}')`], {
    encoding: 'utf8',
  })
  assert.equal(out.status, 0, out.stderr)
  assert.equal(out.stderr, '')
})
