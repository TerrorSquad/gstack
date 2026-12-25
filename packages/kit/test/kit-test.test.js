// Each test builds a real git repo, changes something on a branch and asks the real command what it ran.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'

const BIN = join(import.meta.dirname, '../bin/kit-test.js')
const made = []
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })))

const CONFIG = `export default {
  alias: { '#shared': 'shared' },
  everything: ['package.json', 'kit.config.mjs'],
  ignore: ['**/*.md'],
  suites: [
    { name: 'unit', run: ['node', 'log.mjs', 'unit'], tests: ['shared/**/*.test.ts'] },
    { name: 'types', run: ['node', 'log.mjs', 'types'] },
    { name: 'e2e', run: ['node', 'log.mjs', 'e2e'], tests: ['e2e/**/*.spec.ts'], hook: false,
      map: [['app/pages/gallery/**', ['e2e/gallery.spec.ts']]] },
  ],
}
`

const FILES = {
  'kit.config.mjs': CONFIG,
  'package.json': '{}',
  // writes what it was asked to run inside .git, so the log is not part of the tree
  'log.mjs': `import { appendFileSync, existsSync } from 'node:fs'
appendFileSync('.git/ran.log', process.argv.slice(2).join(' ') + '\\n')
if (existsSync('.git/fail-' + process.argv[2])) process.exit(1)
`,
  'shared/money.ts': 'export const money = 1\n',
  'shared/price.ts': "import { money } from './money.ts'\nexport const price = money\n",
  'shared/price.test.ts': "import { price } from '#shared/price'\nprice\n",
  'shared/name.ts': 'export const name = 1\n',
  'shared/name.test.ts': "import { name } from './name.ts'\nname\n",
  'app/pages/gallery/index.vue': '<template><div /></template>\n',
  'app/pages/index.vue': '<template><div /></template>\n',
  'e2e/gallery.spec.ts': '\n',
  'e2e/home.spec.ts': '\n',
  'README.md': 'hello\n',
}

function write(dir, path, text) {
  mkdirSync(dirname(join(dir, path)), { recursive: true })
  writeFileSync(join(dir, path), text)
}

/** A repo on a branch off main, holding FILES plus `extra`. */
function repo(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'kit-'))
  made.push(dir)
  for (const [path, text] of Object.entries({ ...FILES, ...extra })) write(dir, path, text)
  const git = (...a) =>
    execFileSync(
      'git',
      ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', ...a],
      {
        cwd: dir,
        encoding: 'utf8',
      },
    )
  git('init', '-q', '-b', 'main')
  git('add', '-A')
  git('commit', '-qm', 'base')
  git('switch', '-qc', 'work')
  return { dir, git, write: (path, text) => write(dir, path, text) }
}

/** Runs the command; returns its exit code, output and the suites it started, sorted arguments. */
function run(r, ...args) {
  const log = join(r.dir, '.git/ran.log')
  rmSync(log, { force: true })
  const out = spawnSync('node', [BIN, ...args], { cwd: r.dir, encoding: 'utf8' })
  const ran = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
  return { code: out.status, ran, out: out.stdout + out.stderr }
}

test('one changed test file runs only itself, and no end-to-end test', () => {
  const r = repo()
  r.write('shared/name.test.ts', "import { name } from './name.ts'\nname + 1\n")
  assert.deepEqual(run(r).ran, ['unit shared/name.test.ts', 'types'])
})

test('a changed source runs the tests that import it, through other files and aliases', () => {
  const r = repo()
  r.write('shared/money.ts', 'export const money = 2\n')
  assert.deepEqual(run(r).ran, ['unit shared/price.test.ts', 'types', 'e2e'])
})

test('a committed change counts as much as an uncommitted one', () => {
  const r = repo()
  r.write('shared/money.ts', 'export const money = 2\n')
  r.git('commit', '-qam', 'money')
  assert.equal(run(r).ran[0], 'unit shared/price.test.ts')
})

test('a deleted source runs the tests that imported it', () => {
  const r = repo()
  rmSync(join(r.dir, 'shared/money.ts'))
  assert.equal(run(r).ran[0], 'unit shared/price.test.ts')
})

test('a file in `everything` runs every suite whole', () => {
  const r = repo()
  r.write('package.json', '{ "a": 1 }')
  assert.deepEqual(run(r).ran, ['unit shared/name.test.ts shared/price.test.ts', 'types', 'e2e'])
})

test('a change to ignored files only, or no change, runs nothing', () => {
  const r = repo()
  assert.deepEqual(run(r).ran, [])
  r.write('README.md', 'more\n')
  assert.deepEqual(run(r).ran, [])
})

test('a test that reads the disk always runs, because its inputs cannot be seen', () => {
  const r = repo({
    'shared/files.test.ts': "import { readFileSync } from 'node:fs'\nreadFileSync\n",
  })
  r.write('README.md', 'more\n')
  assert.deepEqual(run(r).ran, ['unit shared/files.test.ts'])
})

test('a mapped source runs only its specs; an unmapped one runs them all', () => {
  const r = repo()
  r.write('app/pages/gallery/index.vue', '<template><p /></template>\n')
  assert.deepEqual(run(r).ran, ['types', 'e2e e2e/gallery.spec.ts'])
  r.write('app/pages/index.vue', '<template><p /></template>\n')
  assert.deepEqual(run(r).ran, ['types', 'e2e'])
})

test('a changed spec runs itself', () => {
  const r = repo()
  r.write('e2e/home.spec.ts', '// new\n')
  assert.deepEqual(run(r).ran, ['types', 'e2e e2e/home.spec.ts'])
})

test('a tree that passed is not tested again, committed or not; --all runs it anyway', () => {
  const r = repo()
  r.write('shared/money.ts', 'export const money = 2\n')
  run(r)
  assert.deepEqual(run(r).ran, [])
  r.git('commit', '-qam', 'money')
  assert.deepEqual(run(r, '--hook').ran, [])
  assert.equal(run(r, '--all').ran.length, 3)
})

test('the hook leaves out suites marked `hook: false`, and does not mark them as passed', () => {
  const r = repo()
  r.write('shared/money.ts', 'export const money = 2\n')
  assert.deepEqual(run(r, '--hook').ran, ['unit shared/price.test.ts', 'types'])
  assert.deepEqual(run(r).ran, ['e2e'])
})

test('a failing suite stops the run, fails the command and is not remembered', () => {
  const r = repo()
  writeFileSync(join(r.dir, '.git/fail-types'), '')
  r.write('shared/money.ts', 'export const money = 2\n')
  const first = run(r)
  assert.equal(first.code, 1)
  assert.deepEqual(first.ran, ['unit shared/price.test.ts', 'types'])
  rmSync(join(r.dir, '.git/fail-types'))
  assert.deepEqual(run(r).ran, ['types', 'e2e'])
})

test('--list says what would run and runs nothing, and remembers nothing', () => {
  const r = repo()
  r.write('shared/money.ts', 'export const money = 2\n')
  const listed = run(r, '--list')
  assert.deepEqual(listed.ran, [])
  assert.match(listed.out, /unit: 1 of 2 test files/)
  assert.equal(run(r).ran.length, 3)
})

test('an edit of the same size in the same second is still a new tree', () => {
  const r = repo()
  // Git decides by size and time whether to read a file again; a wrong tree hash would skip tests.
  // Never the base's own content (1), or there would be nothing to test.
  const set = (n) => r.write('shared/money.ts', `export const money = ${n}\n`)
  for (let i = 0; i < 12; i++) {
    const [first, second] = [2 + (i % 4), 6 + (i % 4)]
    set(first)
    r.git('add', '-A')
    set(second)
    run(r, '--all')
    set(first)
    assert.ok(run(r).ran.length > 0, `edit ${i} was taken for the tree that had passed`)
  }
})

test('a suite with `when` runs only if one of those files changed', () => {
  const config = `export default { suites: [{ name: 'own', run: ['node', 'log.mjs', 'own'], when: ['shared/**'] }] }\n`
  const r = repo({ 'kit.config.mjs': config })
  r.write('app/pages/index.vue', '<template><p /></template>\n')
  assert.deepEqual(run(r).ran, [])
  r.write('shared/money.ts', 'export const money = 2\n')
  assert.deepEqual(run(r).ran, ['own'])
})

test('a pass against a narrower base does not count for the whole difference', () => {
  const r = repo()
  r.write('shared/money.ts', 'export const money = 2\n')
  r.git('commit', '-qam', 'money')
  r.write('shared/name.ts', 'export const name = 2\n')
  r.git('commit', '-qam', 'name')
  assert.equal(run(r, '--base', 'HEAD~1').ran[0], 'unit shared/name.test.ts')
  assert.equal(run(r).ran[0], 'unit shared/name.test.ts shared/price.test.ts')
  // a full run, on the other hand, holds against any base
  run(r, '--all')
  assert.deepEqual(run(r, '--base', 'HEAD~1').ran, [])
})

test('an `@/` import with no alias for it is not mistaken for a package', () => {
  const r = repo({ 'shared/at.test.ts': "import { name } from '@/shared/name'\nname\n" })
  r.write('shared/money.ts', 'export const money = 2\n')
  assert.equal(run(r).ran[0], 'unit shared/at.test.ts shared/price.test.ts')
})

test('the hook skips a folder that just passed, and a commit that passed with unsaved work on top', () => {
  const r = repo()
  r.write('shared/money.ts', 'export const money = 2\n')
  r.git('commit', '-qam', 'money')
  r.write('shared/name.ts', 'export const name = 2\n')
  run(r)
  assert.deepEqual(run(r, '--hook').ran, [])
  r.git('stash', '-q')
  run(r, '--all')
  r.git('stash', 'pop', '-q')
  assert.deepEqual(run(r, '--hook').ran, [])
})
