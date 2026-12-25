// A clean public copy of a private repository, from HEAD, for a person to look at and publish by hand:
//   kit-export <empty folder>
// Left out: `export.exclude` in kit.config, and env files but the example. In Markdown, what stands between
// <!-- private --> and <!-- /private --> goes. The copy is then looked through; anything personal fails it.
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { matches } from './affected.ts'
import { loadProject } from './project.ts'
import { gitleaks, hidden, personal } from './scrub.ts'
import { tempDir } from './tmp.ts'

const { root, config } = await loadProject('kit-export')
const stop = (why: string, code = 1): never => {
  console.error(`kit-export: ${why}`)
  process.exit(code)
}
if (!process.argv[2]) stop('usage: kit-export <empty folder>', 2)
const out = resolve(process.argv[2]!)
if (existsSync(out) && readdirSync(out).length) stop(`${out} is not empty`, 2)

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 })
const archive = join(tempDir('kit-export-'), 'head.tar')
git('archive', '--format=tar', `--output=${archive}`, 'HEAD')
mkdirSync(out, { recursive: true })
execFileSync('tar', ['-xf', archive, '-C', out])

const exclude = config.export?.exclude ?? []
const env = (path: string) => /(^|\/)\.env(\.[^/]+)?$/.test(path) && !path.endsWith('.env.example')
const kept: string[] = []
for (const path of git('ls-tree', '-r', '-z', '--name-only', 'HEAD').split('\0').filter(Boolean)) {
  if (!matches(path, exclude) && !env(path)) {
    kept.push(path)
    continue
  }
  rmSync(join(out, path), { force: true })
  // and the folders that leaves empty
  try {
    for (let dir = dirname(path); dir !== '.'; dir = dirname(dir)) rmdirSync(join(out, dir))
  } catch {
    // not empty yet
  }
}

const words = hidden(root)
const allow = config.scrub?.allow ?? []
const found: string[] = []
for (const path of kept) {
  const data = readFileSync(join(out, path))
  if (data.subarray(0, 8000).includes(0)) continue
  let text = data.toString()
  if (path.endsWith('.md')) {
    const clean = text.replace(/^[ \t]*<!-- private -->[\s\S]*?<!-- \/private -->[ \t]*\n?/gm, '')
    if (clean.includes('<!-- private -->')) stop(`${path}: a private block is never closed`)
    if (clean !== text) writeFileSync(join(out, path), (text = clean))
  }
  const kinds = new Set(personal(text, words, allow).map((f) => f.kind))
  if (kinds.size) found.push(`${path}: ${[...kinds].join(', ')}`)
}
const secrets = gitleaks(out, 'dir')
for (const line of found) console.log(`kit-export: ${line}`)
if (secrets === 'missing')
  stop('gitleaks did not run (is it installed?), so the copy was not checked for secrets')
if (secrets === 'found' || found.length)
  stop(`not clean: the copy is in ${out} to look at, do not publish it`)
console.log(
  `kit-export: ${kept.length} files in ${out}. Read it through, then make the public repository by hand.`,
)
