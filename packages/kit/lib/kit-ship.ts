// From a finished branch to the live site, stopping at the first thing that fails: checks, pull request, merge,
// version tag, deploy, and a look at what is live.   kit-ship "Title of the change" [--dry-run]
// The version is the one in package.json if it has no tag yet; otherwise it is bumped from the commit messages.
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'

import { loadProject } from './project.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'dry-run': { type: 'boolean' } },
})
const { root, config } = await loadProject('kit-ship')
const ship = config.ship
const title = positionals[0]

function fail(why: string): never {
  console.error(`kit-ship: ${why}`)
  process.exit(1)
}
const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
const git = (...args: string[]) => run('git', ...args)
const ok = (command: string, ...args: string[]) =>
  spawnSync(command, args, { cwd: root }).status === 0
const shell = (command: string) =>
  spawnSync(command, { cwd: root, shell: true, stdio: 'inherit' }).status === 0

if (!ship?.deploy || !ship.live) fail('needs `ship: { deploy, live }` in kit.config')
if (!ship.check && !config.verify?.length)
  fail('needs checks: `verify` or `ship.check` in kit.config')
if (!title) fail('usage: kit-ship "Title of the change" [--dry-run]')

const into = ship.into ?? ['main']
const last = into.at(-1)!
const skip = ship.skipCi ? ' [skip ci]' : ''
const branch = git('branch', '--show-current')
if (!branch || [...into, 'main', 'master'].includes(branch))
  fail(`not from '${branch}': make a branch`)
if (git('status', '--porcelain')) fail('commit first')
git('fetch', '-q', '--tags', 'origin')
if (!ok('git', 'merge-base', '--is-ancestor', `origin/${into[0]}`, 'HEAD'))
  fail(
    `this branch is behind origin/${into[0]}: merge or rebase it first, so what is checked is what ships`,
  )

const manifest = join(root, 'package.json')
const current: string = JSON.parse(readFileSync(manifest, 'utf8')).version
if (!current) fail('package.json has no version')
const tagged = ok('git', 'rev-parse', '-q', '--verify', `refs/tags/v${current}`)

/** The next version, from what the commits since the current one's tag say (conventional commits). */
function bumped() {
  const messages = git('log', '--no-merges', '--format=%B%x00', `v${current}..HEAD`).split('\0')
  if (!messages.some((m) => m.trim()))
    fail(`v${current} is out already and there are no new commits`)
  const [major, minor, patch] = current.split(/[.-]/).map(Number) as [number, number, number]
  const breaking = messages.some((m) => /^\s*\w+(\([^)]*\))?!:|BREAKING[ -]CHANGE:/.test(m))
  // before 1.0 a breaking change raises the minor number
  if (breaking && major > 0) return `${major + 1}.0.0`
  if (breaking || messages.some((m) => /^\s*feat(\([^)]*\))?:/.test(m)))
    return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}
const version = tagged ? bumped() : current
const tag = `v${version}`

console.log(`kit-ship: version ${version}, ${branch} -> ${into.join(' -> ')}, then ${ship.deploy}`)
if (values['dry-run']) process.exit(0)

if (tagged) {
  writeFileSync(
    manifest,
    readFileSync(manifest, 'utf8').replace(/("version"\s*:\s*")[^"]*/, `$1${version}`),
  )
  git('commit', '-qm', `chore(release): ${version}${skip}`, 'package.json')
}

const checked = ship.check
  ? shell(ship.check)
  : spawnSync(process.execPath, [join(import.meta.dirname, '../bin/kit-verify.js')], {
      cwd: root,
      stdio: 'inherit',
    }).status === 0
if (!checked) fail('the checks failed: nothing was pushed')

git('push', '-q', '-u', 'origin', branch)
const notes = git('log', '--no-merges', '--format=- %s', `origin/${into[0]}..HEAD`)
let head = branch
for (const base of into) {
  // one may be open already, from a run that stopped half way
  const made = spawnSync(
    'gh',
    ['pr', 'create', '--head', head, '--base', base, '--title', `${title}${skip}`, '--body', notes],
    {
      cwd: root,
      encoding: 'utf8',
    },
  )
  if (ship.ci) {
    await sleep(15_000)
    if (!shell(`gh pr checks ${head} --watch --fail-fast`)) fail(`CI is not green on ${head}`)
  }
  let merged = false
  let said = made.stderr
  // GitHub needs a moment before it knows that a request can be merged
  for (let attempt = 0; attempt < 5 && !merged; attempt++) {
    if (attempt) await sleep(2000)
    const merge = spawnSync(
      'gh',
      ['pr', 'merge', head, '--merge', '--subject', `Merge: ${title}${skip}`],
      {
        cwd: root,
        encoding: 'utf8',
      },
    )
    said += merge.stderr
    merged =
      merge.status === 0 &&
      run('gh', 'pr', 'view', head, '--json', 'state', '--jq', '.state') === 'MERGED'
  }
  if (!merged) fail(`${head} did not merge into ${base}:\n${said.trim()}`)
  console.log(`kit-ship: merged ${head} into ${base}`)
  head = base
}
ok('git', 'push', '-q', 'origin', '--delete', branch)

git('fetch', '-q', 'origin')
git('tag', '-a', tag, '-m', `${title}${skip}`, `origin/${last}`)
git('push', '-q', 'origin', tag)
// deploy exactly what was tagged
git('switch', '-q', '--detach', `origin/${last}`)
if (!shell(ship.deploy))
  fail(`${tag} is merged and tagged, but the deploy failed. Run it again from here: ${ship.deploy}`)

const wanted = new RegExp(`(?<![\\d.])${version.replaceAll('.', '\\.')}(?![\\d.])`)
const until = Date.now() + (ship.wait ?? 120) * 1000
let live = false
while (!live && Date.now() < until) {
  live = await fetch(ship.live, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    .then(async (r) => wanted.test(await r.text()))
    .catch(() => false)
  if (!live) await sleep(2000)
}
if (!live) fail(`deployed, but ${ship.live} does not show ${version}`)

if (
  ship.release &&
  !ok('gh', 'release', 'create', tag, '--verify-tag', '--title', tag, '--generate-notes')
)
  console.error(`kit-ship: ${tag} is live, but the GitHub release was not created`)
// back on the released branch, where possible (in a worktree it may be checked out elsewhere)
if (ok('git', 'switch', '-q', last)) ok('git', 'pull', '-q', '--ff-only')
console.log(`kit-ship: ${tag} is live (${ship.live})`)
