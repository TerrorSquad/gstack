#!/usr/bin/env node
// Runs the tests a change can affect, and never tests the same tree twice.
//   kit-test           what changed since the base branch
//   kit-test --all     everything, passed before or not
//   kit-test --hook    for a pre-push hook: leaves out suites marked `hook: false`
//   kit-test --list    says what would run
//   kit-test --base <ref>
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import { everything, select } from '../lib/affected.js'

const { values: opt } = parseArgs({
  options: {
    all: { type: 'boolean' },
    hook: { type: 'boolean' },
    list: { type: 'boolean' },
    base: { type: 'string' },
  },
})

const git = (args, env) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    maxBuffer: 1 << 26,
  }).trim()
const lines = (args) => git(args).split('\0').filter(Boolean)

// A git hook sets these, and they would point the commands below at the wrong index.
for (const name of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']) delete process.env[name]
process.chdir(git(['rev-parse', '--show-toplevel']))
const root = process.cwd()

const file = resolve(root, 'kit.config.mjs')
if (!existsSync(file)) {
  console.error('kit-test: no kit.config.mjs at the root of the repository')
  process.exit(2)
}
const config = (await import(pathToFileURL(file))).default

/** The git tree of the working folder as it would be committed: tracked and untracked, not ignored. */
function treeHash() {
  const dir = mkdtempSync(join(tmpdir(), 'kit-index-'))
  const index = join(dir, 'index')
  // Starting from the real index keeps git from reading every file again.
  const real = git(['rev-parse', '--git-path', 'index'])
  if (existsSync(real)) {
    copyFileSync(real, index)
    // Git trusts a file's size and time only when the file is older than the index. A fresh copy looks newer than an
    // edit made in the same second, and that edit would be missed: keep the real index's time, rounded down.
    const written = Math.floor(statSync(real).mtimeMs / 1000)
    utimesSync(index, written, written)
  }
  git(['add', '-A'], { GIT_INDEX_FILE: index })
  const tree = git(['write-tree'], { GIT_INDEX_FILE: index })
  rmSync(dir, { recursive: true, force: true })
  return tree
}

function baseRef() {
  const known = (ref) =>
    spawnSync('git', ['rev-parse', '-q', '--verify', `${ref}^{commit}`]).status === 0
  const base = [opt.base, config.base, 'origin/main', 'main'].find((ref) => ref && known(ref))
  return base && git(['merge-base', base, 'HEAD'])
}

const stampFile = git(['rev-parse', '--git-path', 'kit-tested'])
const stamps = existsSync(stampFile) ? JSON.parse(readFileSync(stampFile, 'utf8')) : {}
const tree = treeHash()
// The hook pushes HEAD, so a HEAD that passed is enough even with unsaved work on top of it.
const asked = opt.hook ? [tree, git(['rev-parse', 'HEAD^{tree}'])] : [tree]

const base = baseRef()
const untracked = lines(['ls-files', '-z', '-o', '--exclude-standard'])
const tracked = [...lines(['ls-files', '-z']), ...untracked].filter((f) => existsSync(f))
// With no base to compare with, everything counts as changed.
const changed = base
  ? [...lines(['diff', '-z', '--name-only', '--no-renames', base]), ...untracked]
  : tracked

for (const suite of config.suites) {
  const say = (text) => console.log(`kit-test: ${suite.name}: ${text}`)
  if (opt.hook && suite.hook === false) {
    say('left out of the hook')
    continue
  }
  // A full run holds for any base; a selected one only for the base it was selected against.
  const passed = stamps[suite.name]
  if (!opt.all && asked.includes(passed?.tree) && (passed.base === 'all' || passed.base === base)) {
    say('this tree already passed')
    continue
  }
  const picked = opt.all
    ? everything(suite, tracked)
    : select({ root, config, suite, tracked, changed })
  if (!picked) {
    say('nothing it covers changed')
    continue
  }
  say(picked.why)
  if (opt.list) {
    for (const f of picked.files) console.log(`  ${f}`)
    continue
  }
  const [command, ...args] = suite.run
  const { status } = spawnSync(command, [...args, ...picked.files], { stdio: 'inherit' })
  if (status !== 0) process.exit(status ?? 1)
  stamps[suite.name] = { tree, base: opt.all ? 'all' : base }
  writeFileSync(stampFile, JSON.stringify(stamps))
}
