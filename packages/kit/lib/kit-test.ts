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
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { everything, select } from './affected.ts'
import { gitList, loadProject } from './project.ts'
import { age, load, save } from './recording.ts'

const { values: opt } = parseArgs({
  options: {
    all: { type: 'boolean' },
    hook: { type: 'boolean' },
    list: { type: 'boolean' },
    base: { type: 'string' },
  },
})

// A git hook sets these, and `add -A` below needs its own index.
delete process.env.GIT_INDEX_FILE
const { root, config } = await loadProject('kit-test')
const gitIn = (args: string[], env?: Record<string, string>) =>
  execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env } }).trim()

/** The git tree of the working folder as it would be committed: tracked and untracked, not ignored. */
function treeHash() {
  const dir = mkdtempSync(join(tmpdir(), 'kit-index-'))
  const index = join(dir, 'index')
  // Starting from the real index keeps git from reading every file again.
  const real = gitIn(['rev-parse', '--git-path', 'index'])
  if (existsSync(real)) {
    copyFileSync(real, index)
    // Git trusts a file's size and time only when the file is older than the index. A fresh copy looks newer than an
    // edit made in the same second, and that edit would be missed: keep the real index's time, rounded down.
    const written = Math.floor(statSync(real).mtimeMs / 1000)
    utimesSync(index, written, written)
  }
  gitIn(['add', '-A'], { GIT_INDEX_FILE: index })
  const tree = gitIn(['write-tree'], { GIT_INDEX_FILE: index })
  rmSync(dir, { recursive: true, force: true })
  return tree
}

function baseRef() {
  const known = (ref: string) =>
    spawnSync('git', ['rev-parse', '-q', '--verify', `${ref}^{commit}`]).status === 0
  const base = [opt.base, config.base, 'origin/main', 'main'].find((ref) => ref && known(ref))
  return base && gitIn(['merge-base', base, 'HEAD'])
}

const stampFile = gitIn(['rev-parse', '--git-path', 'kit-tested'])
const stamps: Record<string, { tree: string; base?: string }> = existsSync(stampFile)
  ? JSON.parse(readFileSync(stampFile, 'utf8'))
  : {}
const tree = treeHash()
// The hook pushes HEAD, so a HEAD that passed is enough even with unsaved work on top of it.
const asked = opt.hook ? [tree, gitIn(['rev-parse', 'HEAD^{tree}'])] : [tree]

const base = baseRef()
const untracked = gitList('ls-files', '-z', '-o', '--exclude-standard')
const tracked = [...gitList('ls-files', '-z'), ...untracked].filter((f) => existsSync(f))
// With no base to compare with, everything counts as changed.
const changed = base
  ? [...gitList('diff', '-z', '--name-only', '--no-renames', base), ...untracked]
  : tracked

for (const suite of config.suites ?? []) {
  const say = (text: string) => console.log(`kit-test: ${suite.name}: ${text}`)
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
  let recording = suite.record ? load(suite.name) : undefined
  if (recording) {
    const limit = (suite.record !== true && suite.record?.maxAge) || 50
    const commits = age(recording)
    if (commits === undefined || commits > limit) {
      say(
        commits === undefined
          ? 'the recording is of a commit that is gone'
          : `the recording is ${commits} commits old`,
      )
      recording = undefined
    }
  }
  const picked = opt.all
    ? everything(suite, tracked)
    : select({ root, config, suite, tracked, changed, recording })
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
  // A whole run of a recording suite notes what each spec ran, for the next time.
  const notes =
    suite.record && !picked.files.length ? mkdtempSync(join(tmpdir(), 'kit-record-')) : undefined
  const env = notes ? { ...process.env, KIT_RECORD_DIR: notes } : process.env
  const { status } = spawnSync(command!, [...args, ...picked.files], { stdio: 'inherit', env })
  if (notes) {
    const specs = save(suite.name, notes, tracked, tree)
    if (specs) say(`recorded what ${specs} specs ran`)
    rmSync(notes, { recursive: true, force: true })
  }
  if (status !== 0) process.exit(status ?? 1)
  stamps[suite.name] = { tree, base: opt.all ? 'all' : base }
  writeFileSync(stampFile, JSON.stringify(stamps))
}
