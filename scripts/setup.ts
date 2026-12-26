// Makes this starter into your project: asks what it is, removes what you did not pick, and writes `.env`.
//
//   pnpm run setup
//   pnpm run setup --data d1 --host cloudflare --with feedback,changelog --name "My App" --yes
//     --description "What it is, in one line" --public
//
// `--data supabase|d1|none` (none is a plain site), `--with` a list of features or `all`; with `--yes`, what `--with`
// does not name is removed. Run it once, on a fresh copy with nothing uncommitted: git is the way back.
import { consola } from 'consola'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import type { Integration } from './integrations'

import {
  applyChoice,
  type Choice,
  checkChoice,
  type Data,
  type FeatureId,
  FEATURES,
  featuresFor,
  type Host,
  HOSTS,
  leaveTemplate,
} from './strip'

// Pure .env rewriter. `picks` = set of enabled integration ids.
// Preserves existing lines verbatim; only flips known flags and appends
// missing keys for picked integrations. Never overwrites an existing value.
export function rewriteEnv(
  envText: string,
  picks: Set<string>,
  integrations: Integration[],
): string {
  const lines = envText.split('\n')
  const present = new Set<string>()
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=/)
    if (m) present.add(m[1])
  }

  // Map every known flag to its desired value (true if picked, false otherwise).
  const flagValue = new Map<string, boolean>()
  for (const it of integrations) {
    if (it.flag) flagValue.set(it.flag, picks.has(it.id))
  }

  // Pass 1: flip flags in place, preserve everything else.
  const rewritten = lines.map((line) => {
    const m = line.match(/^(\s*)([A-Z0-9_]+)(\s*=).*$/)
    if (!m) return line
    const [, indent, key, eq] = m
    if (flagValue.has(key)) return `${indent}${key}${eq}${flagValue.get(key)}`
    return line
  })

  // Pass 2: append missing keys for picked integrations, grouped by category.
  const additions: string[] = []
  const byCategory = new Map<string, string[]>()
  for (const it of integrations) {
    if (it.flag && !picks.has(it.id)) continue // unpicked flagged → dormant, no keys
    for (const v of [...it.required, ...(it.optional ?? [])]) {
      if (present.has(v.key)) continue
      present.add(v.key)
      const stub = v.hint ? `${v.key}= # ${v.hint}` : `${v.key}=`
      const bucket = byCategory.get(it.category) ?? []
      bucket.push(stub)
      byCategory.set(it.category, bucket)
    }
  }
  for (const [category, stubs] of byCategory) {
    additions.push('', `# --- ${category} ---`, ...stubs)
  }

  const body = rewritten.join('\n')
  return additions.length
    ? `${body}${body.endsWith('\n') ? '' : '\n'}${additions.join('\n')}\n`
    : body
}

/** `.env` for the kept features: their settings on, their keys stubbed, and the secret D1's sign-in needs. */
export function envFor(
  current: string,
  features: FeatureId[],
  integrations: Integration[],
): string {
  const flags = features.map((id) => (FEATURES[id] as { flag?: string }).flag).filter(Boolean)
  const secret = () => randomBytes(32).toString('base64')
  return rewriteEnv(current, new Set(flags as string[]), integrations)
    .replace(/^NUXT_AUTH_SECRET=$/m, () => `NUXT_AUTH_SECRET=${secret()}`)
    .replace(/^# NUXT_APP_SECRET=$/m, () => `NUXT_APP_SECRET=${secret()}`)
}

/** `owner/name` of the GitHub remote, when the project already has one. */
export const repoFrom = (remote: string): string | undefined =>
  /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(remote)?.[1]

function githubRepo() {
  try {
    return repoFrom(
      execFileSync('git', ['remote', 'get-url', 'origin'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }),
    )
  } catch {
    return undefined
  }
}

const pick = async <T extends string>(question: string, options: [T, string][]): Promise<T> =>
  (await consola.prompt(question, {
    type: 'select',
    cancel: 'reject',
    options: options.map(([value, label]) => ({ value, label })),
  })) as unknown as T

async function askData(): Promise<Data> {
  const kind = await pick('A site, or an app people sign in to?', [
    ['site', 'Site: public pages, no database'],
    ['app', 'App: accounts and data'],
  ])
  if (kind === 'site') return 'none'
  return await pick('Data and sign-in?', [
    ['supabase', 'Supabase (Postgres, row rules), on Vercel. Organisations, admin, billing.'],
    ['d1', 'Better Auth and Cloudflare D1, on Workers. One account per person.'],
  ])
}

async function main() {
  const { values } = parseArgs({
    options: {
      data: { type: 'string' },
      host: { type: 'string' },
      with: { type: 'string' },
      name: { type: 'string' },
      description: { type: 'string' },
      public: { type: 'boolean' },
      yes: { type: 'boolean' },
    },
  })
  if (
    existsSync('.git') &&
    execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()
  )
    throw new Error(
      'commit or stash your changes first: setup deletes files, and git is the way back',
    )

  const data = (values.data ?? (await askData())) as Data
  if (!(data in HOSTS)) throw new Error(`--data is one of ${Object.keys(HOSTS).join(', ')}`)
  const host = (values.host ??
    (HOSTS[data].length === 1
      ? HOSTS[data][0]
      : values.yes
        ? HOSTS[data][0]
        : await pick(
            'Hosting?',
            HOSTS[data].map((h): [Host, string] => [h, h]),
          ))) as Host

  const offered = featuresFor(data)
  let features: FeatureId[]
  if (values.with === 'all') features = offered
  else if (values.with !== undefined || values.yes)
    features = (values.with ?? '').split(',').filter(Boolean) as FeatureId[]
  else
    features = (await consola.prompt('Keep which features? Everything else is removed.', {
      type: 'multiselect',
      required: false,
      cancel: 'reject',
      options: offered.map((id) => ({ value: id, label: FEATURES[id].label })),
    })) as unknown as FeatureId[]

  const name =
    values.name ??
    (values.yes
      ? ''
      : String(
          await consola.prompt("The project's name?", {
            type: 'text',
            default: '',
            cancel: 'reject',
          }),
        ).trim())

  const description =
    values.description ??
    (values.yes
      ? ''
      : String(
          await consola.prompt('One line: what is it?', {
            type: 'text',
            default: '',
            cancel: 'reject',
          }),
        ).trim())
  const open =
    values.public ??
    (values.yes
      ? false
      : await consola.prompt('Will the code be public (open source)?', {
          type: 'confirm',
          initial: false,
          cancel: 'reject',
        }))

  const choice: Choice = { data, host, features }
  const errors = checkChoice(choice)
  if (errors.length) throw new Error(errors.join('; '))

  const removed = offered.filter((id) => !features.includes(id))
  consola.box(
    `data: ${data}\nhosting: ${host}\nkeeps: ${features.join(', ') || 'no optional feature'}\nremoves: ${removed.join(', ') || 'no optional feature'}`,
  )
  if (
    !values.yes &&
    !(await consola.prompt('Remove the rest and make the project?', {
      type: 'confirm',
      cancel: 'reject',
    }))
  )
    return

  const dir = process.cwd()
  const { version } = JSON.parse(readFileSync('packages/kit/package.json', 'utf8'))
  const kit = `github:TerrorSquad/gstack#kit-v${version}&path:/packages/kit`
  applyChoice(dir, choice)
  if (name) execFileSync('node', ['scripts/rename.mjs', name], { stdio: 'inherit' })
  leaveTemplate(dir, {
    name: name || basename(dir),
    choice,
    kit,
    today: new Date().toISOString().slice(0, 10),
    about: { description, open, repo: githubRepo() },
  })

  // read now, so it lists what is left
  const { integrations } = (await import(
    pathToFileURL(resolve('scripts/integrations.ts')).href
  )) as {
    integrations: Integration[]
  }
  const from = existsSync('.env') ? '.env' : '.env.example'
  writeFileSync('.env', envFor(readFileSync(from, 'utf8'), features, integrations))

  execFileSync('pnpm', ['install', '--no-frozen-lockfile'], { stdio: 'inherit' })
  // files that lost marked lines are not as the formatter would write them
  execFileSync('pnpm', ['fmt'], { stdio: 'inherit' })
  consola.success('Done. Look through `git status`, commit, then follow README.md.')
  consola.info('`.env` has blanks to fill in; `pnpm run doctor` says which matter.')
}

// Only run the CLI when executed directly (`pnpm run setup`), not when imported by
// the test. import.meta.main is set by tsx/Node for the entry module.
if (import.meta.main) {
  main().catch((e) => {
    consola.error(e.message)
    process.exit(1)
  })
}
