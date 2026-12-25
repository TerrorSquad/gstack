// Download budgets for a built site: fails when a budget is passed, and when there is nothing to measure.
//   kit-size          after the build
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, matchesGlob } from 'node:path'
import { gzipSync } from 'node:zlib'

import { loadProject } from './project.ts'

const { root, config } = await loadProject('kit-size')
if (!config.size) {
  console.error('kit-size: no `size` in kit.config.ts')
  process.exit(2)
}
const { dir = 'dist', page = 'index.html', budgets } = config.size

const fail = (text: string) => {
  console.error(`✗ ${text}`)
  process.exitCode = 1
}

if (!existsSync(join(root, dir))) {
  fail(`${dir} is not there: build first`)
  process.exit()
}
// Only a budget about the first load needs a page: a server-rendered build has none.
const entry = join(root, dir, page)
if (budgets.some((b) => b.initial) && !existsSync(entry)) {
  fail(`${dir}/${page} is not there: build first`)
  process.exit()
}

const built = readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => statSync(join(root, dir, f)).isFile())

// What the first page asks for. A build may put a base path in front, so the end of the address is matched.
const html = existsSync(entry) ? readFileSync(entry, 'utf8') : ''
const asked = [...html.matchAll(/(?:src|href)=["']?([^"'\s>]+\.(?:m?js|css))/g)].map((m) => m[1]!)
const initial = built.filter((f) => asked.some((url) => url === f || url.endsWith(`/${f}`)))

const measure = (file: string, gzip: boolean) => {
  const bytes = readFileSync(join(root, dir, file))
  return (gzip ? gzipSync(bytes).length : bytes.length) / 1024
}
const kb = (n: number) => `${n.toFixed(1)} KB`
const claimed = new Set<string>()

for (const budget of budgets) {
  const { name, gzip = true } = budget
  const matching = budget.initial
    ? initial
    : built.filter((f) => [budget.files ?? []].flat().some((glob) => matchesGlob(f, glob)))
  if (!matching.length) {
    fail(
      budget.initial
        ? `${name}: ${page} loads no file of the build`
        : `${name}: no file matches ${budget.files}`,
    )
    continue
  }
  // A file held to an `each` budget is not held to a later, wider one.
  const files = budget.each ? matching.filter((f) => !claimed.has(f)) : matching
  if (budget.each) files.forEach((f) => claimed.add(f))
  if (budget.never) {
    for (const f of files) {
      const found = readFileSync(join(root, dir, f), 'utf8').match(budget.never)
      if (found) fail(`${name}: ${f} holds ${found[0]}`)
    }
  }
  const warn = (what: string, size: number) => {
    if (budget.warn && size > budget.warn)
      console.warn(`  ${what} is past ${budget.warn} KB: check what grew`)
  }
  if (budget.each) {
    const sizes = files.map((f) => [f, measure(f, gzip)] as const).toSorted((a, b) => b[1] - a[1])
    // Only the largest is worth a line; the ones past the limit get their own.
    if (sizes[0])
      console.log(`${name}: the largest of ${files.length} is ${sizes[0][0]}, ${kb(sizes[0][1])}`)
    for (const [f, size] of sizes) {
      if (size > budget.each) fail(`${name}: ${f} is ${kb(size)}, past its ${budget.each} KB`)
      warn(f, size)
    }
  } else {
    const size = files.reduce((sum, f) => sum + measure(f, gzip), 0)
    console.log(`${name}: ${kb(size)} in ${files.length} file(s)`)
    if (budget.total && size > budget.total)
      fail(`${name}: ${kb(size)} is past its ${budget.total} KB`)
    warn(name, size)
  }
}
