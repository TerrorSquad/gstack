// Everything a repository has ever held, looked through before it goes public:
//   kit-scrub            every commit of every branch and tag: secrets, emails, home paths, machine names, the words
//                        in .pii, in every file version and commit message. Read only.
//   kit-scrub --staged   secrets in what is about to be committed
// The values go into .kit-scrub/report.tsv (ignored by git); only kinds and places are printed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { loadProject } from './project.ts'
import { gitleaks, hidden, personal } from './scrub.ts'
import { tempDir } from './tmp.ts'

const { root, config } = await loadProject('kit-scrub')
const git = (args: string[], input?: string) =>
  execFileSync('git', args, { cwd: root, input, maxBuffer: 1 << 30 })
const lines = (args: string[], input?: string) =>
  git(args, input).toString().split('\n').filter(Boolean)

const noLeaksTool = 'gitleaks did not run (is it installed?), so secrets were NOT looked for'
if (process.argv.includes('--staged')) {
  const copy = `${tempDir('kit-scrub-')}/`
  git(['checkout-index', '-a', `--prefix=${copy}`])
  const secrets = gitleaks(copy, 'dir')
  if (secrets === 'missing') console.error(`kit-scrub: ${noLeaksTool}`)
  process.exit(secrets === 'clean' ? 0 : 1)
}

const folder = join(root, '.kit-scrub')
mkdirSync(folder, { recursive: true })
writeFileSync(join(folder, '.gitignore'), '*\n')
const secrets = gitleaks(
  root,
  'git',
  '--log-opts=--all',
  `--report-path=${join(folder, 'gitleaks.json')}`,
)

const words = hidden(root)
const allow = config.scrub?.allow ?? []
const found = new Map<string, { kind: string; value: string; places: Set<string>; live: boolean }>()
function note(text: string, place: string, live: boolean, wordsOnly = false) {
  for (const { kind, value } of personal(text, words, allow)) {
    if (wordsOnly && kind !== 'word') continue
    const key = `${kind}\t${value}`
    const entry = found.get(key) ?? { kind, value, places: new Set<string>(), live: false }
    entry.places.add(place)
    entry.live ||= live
    found.set(key, entry)
  }
}

const LOCK = /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|Cargo\.lock)$/
// every version of every file, once
const paths = new Map<string, string>()
for (const line of lines(['rev-list', '--all', '--objects'])) {
  const space = line.indexOf(' ')
  if (space > 0) paths.set(line.slice(0, space), line.slice(space + 1))
}
const now = new Set(lines(['ls-tree', '-r', '--format=%(objectname)', 'HEAD']))
const blobs = lines(
  ['cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'],
  [...paths.keys()].join('\n'),
)
  .map((l) => l.split(' '))
  // ponytail: nothing over 2 MB is read, such files are data or pictures; raise if text files that big appear
  .filter(([, type, size]) => type === 'blob' && Number(size) <= 2e6)
  .map(([sha]) => sha!)
for (let i = 0; i < blobs.length; i += 200) {
  const out = git(['cat-file', '--batch'], blobs.slice(i, i + 200).join('\n'))
  for (let at = 0; at < out.length;) {
    const end = out.indexOf(10, at)
    const [sha, , size] = out.subarray(at, end).toString().split(' ')
    const data = out.subarray(end + 1, end + 1 + Number(size))
    at = end + 2 + Number(size)
    const path = paths.get(sha!)!
    // lock files quote other people's notices; only the project's own words are looked for there
    if (!data.subarray(0, 8000).includes(0))
      note(data.toString(), path, now.has(sha!), LOCK.test(path))
  }
}
for (const entry of git(['log', '--all', '--format=%h%x00%B%x01']).toString().split('\x01')) {
  const [sha, message] = entry.trim().split('\0')
  if (message) note(message, `commit ${sha}`, false)
}

const rows = [...found.values()].map((f) =>
  [f.kind, f.value, f.live ? 'in HEAD' : 'not in HEAD', [...f.places].join(' ')].join('\t'),
)
const authors = [...new Set(lines(['log', '--all', '--format=%an <%ae>%n%cn <%ce>']))]
writeFileSync(
  join(folder, 'report.tsv'),
  [...rows, ...authors.map((a) => `author\t${a}`)].join('\n') + '\n',
)

for (const kind of ['word', 'email', 'home path', 'machine name']) {
  const of = [...found.values()].filter((f) => f.kind === kind)
  if (!of.length) continue
  const places = [...new Set(of.flatMap((f) => [...f.places]))]
  const more = places.length > 8 ? ` and ${places.length - 8} more` : ''
  console.log(`kit-scrub: ${kind} ${of.length}, in ${places.slice(0, 8).join(', ')}${more}`)
}
if (secrets === 'missing') console.log(`kit-scrub: ${noLeaksTool}`)
if (secrets === 'found') console.log('kit-scrub: gitleaks found secrets (.kit-scrub/gitleaks.json)')
console.log(
  `kit-scrub: ${blobs.length} file versions, ${authors.length} commit identities; the values are in .kit-scrub/report.tsv`,
)
process.exit(found.size || secrets !== 'clean' ? 1 : 0)
