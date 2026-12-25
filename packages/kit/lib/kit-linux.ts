// Runs a command inside Playwright's Linux image, so pictures and browser tests come out the same on a Mac as in CI:
//   kit-linux [--platform linux/amd64] -- pnpm exec playwright test --update-snapshots
// The repository is mounted as it is. node_modules, .nuxt and .data are volumes of this checkout's own, so the host's
// binaries never meet Linux's. --print shows the docker call without making it.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'

import { gitList } from './project.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { platform: { type: 'string' }, print: { type: 'boolean' } },
})
const fail = (why: string) => {
  console.error(`kit-linux: ${why}`)
  process.exit(2)
}
if (!positionals.length) fail('usage: kit-linux [--platform linux/amd64] -- <command...>')

const root = gitList('rev-parse', '--show-toplevel')[0]!.trim()
process.chdir(root)

const json = (file: string) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}
const playwright = json('node_modules/@playwright/test/package.json')?.version as string | undefined
if (!playwright) fail('needs @playwright/test installed, to pick the image of the same version')

const project = json('package.json') ?? {}
// pinned by the project, or else the one in use here: not whatever is newest
const here = spawnSync('pnpm', ['--version'], { encoding: 'utf8' }).stdout?.trim()
const pnpm: string =
  project.packageManager?.split('+')[0] ??
  (project.devEngines?.packageManager?.version
    ? `pnpm@${project.devEngines.packageManager.version.replace(/^[^\d]*/, '')}`
    : here
      ? `pnpm@${here}`
      : 'pnpm')

const id = createHash('sha256').update(root).digest('hex').slice(0, 10)
const packages = gitList('ls-files', '-z', '-c', '-o', '--exclude-standard', '*/package.json')
  .filter((f) => existsSync(f))
  .map(dirname)
const mounted = ['node_modules', '.nuxt', '.data', ...packages.map((dir) => `${dir}/node_modules`)]
const volumes = [
  ...mounted.map(
    (path) => `kit-linux-${id}-${path.replace(/^\./, '').replaceAll('/', '-')}:/work/${path}`,
  ),
  'kit-linux-pnpm-store:/root/.pnpm-store',
]
const quote = (word: string) => `'${word.replaceAll("'", "'\\''")}'`

// The container is root: on Linux, what it wrote into the repository goes back to the caller, even after Ctrl+C.
// -xdev stays out of the volumes.
const script = `set -e
touch /tmp/began
trap 'find /work -xdev -newer /tmp/began -user root -exec chown ${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0} {} + 2>/dev/null || true' EXIT
command -v pnpm >/dev/null || npm install --global --silent ${pnpm}
pnpm install --frozen-lockfile --store-dir /root/.pnpm-store --config.confirmModulesPurge=false
${positionals.map(quote).join(' ')}`

const docker = [
  'run',
  '--rm',
  '--init',
  '--ipc=host',
  '--platform',
  values.platform ?? 'linux/amd64',
  '-v',
  `${root}:/work`,
  ...volumes.flatMap((v) => ['-v', v]),
  '-w',
  '/work',
  '-e',
  'CI',
  `mcr.microsoft.com/playwright:v${playwright}-noble`,
  'bash',
  '-c',
  script,
]

if (values.print) {
  console.log(JSON.stringify(docker))
} else {
  // Docker creates on the host each folder a volume is mounted over: take the new, empty ones away again.
  const missing = mounted.filter((path) => !existsSync(path))
  process.on('SIGINT', () => {})
  const { status } = spawnSync('docker', docker, { stdio: 'inherit' })
  for (const path of missing)
    try {
      rmdirSync(path)
    } catch {
      // not there, or something was put in it
    }
  process.exit(status ?? 1)
}
