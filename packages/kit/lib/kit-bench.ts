// Times a server and its pages, compares with the last run on this machine and says what got slower.
//   kit-bench               measure and record
//   kit-bench --no-record   measure only
//   kit-bench --strict      fail when something got slower
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { parseArgs } from 'node:util'

import { gitOk, git, loadProject } from './project.ts'

const { values: opt } = parseArgs({
  options: { 'no-record': { type: 'boolean' }, strict: { type: 'boolean' } },
})
const { root, config } = await loadProject('kit-bench')
const settings = config.bench
if (!settings) {
  console.error('kit-bench: no `bench` in kit.config.ts')
  process.exit(2)
}
const {
  url,
  start,
  prepare,
  env,
  health = '/',
  requests = [],
  pages = [],
  repeat = 10,
  settle = 2000,
} = settings
const resultsFile = join(root, settings.results ?? 'bench.json')

const stopWith = (text: string): never => {
  console.error(`✗ ${text}`)
  process.exit(1)
}

interface Value {
  value: number
  unit: 'ms' | 'MB' | '%'
}
const values = new Map<string, Value>()
const note = (name: string, value: number, unit: Value['unit']) => {
  values.set(name, { value: Math.round(value), unit })
  console.log(`${name}: ${Math.round(value)} ${unit}`)
}

if (prepare) {
  const [command, ...args] = prepare
  if (spawnSync(command!, args, { stdio: 'inherit' }).status !== 0) stopWith('prepare failed')
}

const answers = () =>
  fetch(url + health).then(
    (r) => r.ok,
    () => false,
  )
const probes = mkdtempSync(join(tmpdir(), 'kit-bench-'))
let server: ChildProcess | undefined
// The whole group: `pnpm start` and the like put the server in a child of their own.
const stop = () => {
  if (server?.pid && server.exitCode === null) {
    try {
      process.kill(-server.pid, 'SIGTERM')
    } catch {
      // already gone
    }
  }
  server = undefined
}
process.on('exit', () => {
  stop()
  rmSync(probes, { recursive: true, force: true })
})

if (start) {
  // Measuring a server that was already there would record someone else's numbers.
  if (await answers()) stopWith(`something already answers at ${url}`)
  const probe = ['ts.js', 'probe.ts']
    .map((f) => `--import ${new URL(f, import.meta.url).href}`)
    .join(' ')
  const [command, ...args] = start
  const began = performance.now()
  server = spawn(command!, args, {
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      ...env,
      KIT_PROBE_DIR: probes,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --disable-warning=ExperimentalWarning ${probe}`,
    },
  })
  while (!(await answers())) {
    if (server.exitCode !== null)
      stopWith(`the server stopped with code ${server.exitCode} before answering`)
    if (performance.now() - began > 60_000) stopWith(`no answer at ${url}${health} after 60 s`)
    await wait(20)
  }
  note('start', performance.now() - began, 'ms')
} else if (!(await answers())) {
  stopWith(`nothing answers at ${url}${health}`)
}

const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)]!

for (const path of requests) {
  const times: number[] = []
  for (let i = 0; i < repeat; i++) {
    const began = performance.now()
    const response = await fetch(url + path)
    await response.arrayBuffer()
    if (!response.ok) stopWith(`GET ${path}: ${response.status}`)
    times.push(performance.now() - began)
  }
  note(`GET ${path}`, median(times), 'ms')
}

if (pages.length) {
  // The project's own Playwright, and so the browser it already has.
  const require = createRequire(join(root, 'package.json'))
  const { chromium } = require('@playwright/test') as typeof import('@playwright/test')
  const browser = await chromium.launch()
  for (const path of pages) {
    const page = await browser.newPage()
    await page.addInitScript(() => {
      const seen = { fcp: 0, lcp: 0, long: [] as number[][] }
      Object.assign(window, { kitSeen: seen })
      const watch = (type: string, take: (e: PerformanceEntry) => void) =>
        new PerformanceObserver((list) => list.getEntries().forEach(take)).observe({
          type,
          buffered: true,
        })
      watch('paint', (e) => e.name === 'first-contentful-paint' && (seen.fcp = e.startTime))
      watch('largest-contentful-paint', (e) => (seen.lcp = e.startTime))
      watch('longtask', (e) => seen.long.push([e.startTime, e.duration]))
    })
    const response = await page.goto(url + path, { waitUntil: 'load' })
    if (!response?.ok()) stopWith(`${path}: ${response?.status()}`)
    await page.waitForTimeout(settle)
    const seen = await page.evaluate(
      () =>
        (window as unknown as { kitSeen: { fcp: number; lcp: number; long: number[][] } }).kitSeen,
    )
    note(`${path} FCP`, seen.fcp, 'ms')
    note(`${path} LCP`, seen.lcp, 'ms')
    // Time past 50 ms of every long task after the first paint: what a tap would have waited for.
    const blocking = seen.long
      .filter(([at]) => at! >= seen.fcp)
      .reduce((n, [, d]) => n + Math.max(0, d! - 50), 0)
    note(`${path} blocking`, blocking, 'ms')
    // A page at rest should be doing nothing.
    const session = await page.context().newCDPSession(page)
    await session.send('Performance.enable')
    const busy = async () =>
      (await session.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration')!
        .value
    const before = await busy()
    await page.waitForTimeout(1000)
    note(`${path} busy when idle`, ((await busy()) - before) * 100, '%')
    await page.close()
  }
  await browser.close()
}

if (start) {
  await wait(100)
  const seen = readdirSync(probes).map(
    (f) => JSON.parse(readFileSync(join(probes, f), 'utf8')) as { peak: number; delay: number },
  )
  if (seen.length) {
    // The biggest process is the server; the others only started it.
    const biggest = seen.toSorted((a, b) => b.peak - a.peak)[0]!
    note('memory peak', biggest.peak / 1048576, 'MB')
    note('event loop delay p99', biggest.delay, 'ms')
  }
}
stop()

interface Run {
  date: string
  commit: string
  machine: string
  values: Record<string, number>
}
const history: Run[] = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, 'utf8')) : []
const machine = `${cpus()[0]?.model}, ${cpus().length} cores`
const last = history.findLast((run) => run.machine === machine)
const limit = settings.slower ?? 25
const slower = [...values].flatMap(([name, { value, unit }]) => {
  const was = last?.values[name]
  // A few ms, MB or percent is noise whatever the share; the event loop's delay jumps far more than that.
  const floor = name.startsWith('event loop') ? 50 : 5
  const worse = was !== undefined && value > was * (1 + limit / 100) && value - was > floor
  return worse ? [`${name}: ${value} ${unit}, was ${was}`] : []
})
if (slower.length)
  console.log(`Slower than ${last!.date} by more than ${limit} %:\n  ${slower.join('\n  ')}`)
else
  console.log(
    last
      ? `Nothing more than ${limit} % slower than ${last.date}.`
      : 'No earlier run on this machine.',
  )

if (!opt['no-record']) {
  const commit = gitOk('rev-parse', '-q', '--verify', 'HEAD')
    ? git('rev-parse', '--short', 'HEAD').trim()
    : ''
  const run = { date: new Date().toISOString().slice(0, 10), commit, machine }
  history.push({
    ...run,
    values: Object.fromEntries([...values].map(([name, v]) => [name, v.value])),
  })
  writeFileSync(resultsFile, `${JSON.stringify(history, null, 2)}\n`)
}
if (opt.strict && slower.length) process.exitCode = 1
