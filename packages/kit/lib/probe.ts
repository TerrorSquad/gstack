// Loaded into the server `kit-bench` starts (through NODE_OPTIONS): writes its peak memory and event-loop delay.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { monitorEventLoopDelay } from 'node:perf_hooks'

const dir = process.env.KIT_PROBE_DIR
if (dir) {
  const lag = monitorEventLoopDelay({ resolution: 10 })
  lag.enable()
  let peak = 0
  const write = () => {
    peak = Math.max(peak, process.memoryUsage.rss())
    const delay = Number.isFinite(lag.percentile(99)) ? lag.percentile(99) / 1e6 : 0
    writeFileSync(join(dir, `${process.pid}.json`), JSON.stringify({ peak, delay }))
  }
  write()
  setInterval(write, 50).unref()
}
