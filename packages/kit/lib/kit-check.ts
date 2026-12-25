// Runs the checks a project turns on in kit.config.mjs.
//   kit-check              all of them
//   kit-check i18n pii     only these
//   kit-check --fix        rewrite what can be rewritten
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Checks } from './types.ts'

import { checks, type Context } from './checks.ts'
import { git, gitOk, loadProject, projectFiles } from './project.ts'

const { values: opt, positionals } = parseArgs({
  options: { fix: { type: 'boolean' } },
  allowPositionals: true,
})
const { root, config } = await loadProject('kit-check')

const wanted: Checks = config.checks ?? {}
const known = (name: string): name is keyof Checks => name in checks
const unknown = [...Object.keys(wanted), ...positionals].filter((name) => !known(name))
const off = positionals.filter((name) => known(name) && !wanted[name])
if (unknown.length || off.length) {
  if (unknown.length) console.error(`kit-check: no such check: ${unknown.join(', ')}`)
  if (off.length) console.error(`kit-check: not turned on in kit.config.mjs: ${off.join(', ')}`)
  console.error(`kit-check: the checks are ${Object.keys(checks).join(', ')}`)
  process.exit(2)
}

const ctx: Context = {
  root,
  fix: opt.fix,
  files: projectFiles(),
  exists: existsSync,
  read: (path) => readFileSync(join(root, path), 'utf8'),
  git,
  gitOk,
  note: (text) => console.log(`kit-check: ${text}`),
}

const names = (positionals.length ? positionals : Object.keys(wanted))
  .filter(known)
  .filter((name) => wanted[name])
const problems = names.flatMap((name) => {
  const options = wanted[name] === true ? {} : wanted[name]
  // Each check has its own options; which one runs is only known now.
  const run = checks[name] as (ctx: Context, options: unknown) => string[]
  return run(ctx, options).map((line) => `${name}: ${line}`)
})

if (problems.length) {
  console.error(`✗ ${problems.length} problem(s):\n  ${problems.join('\n  ')}`)
  process.exit(1)
}
console.log(`kit-check: ok (${names.join(', ')})`)
