// Everything that must be green before a merge: the steps of `verify` in kit.config, in order, stopping at the first
// that fails. Commands listed together run side by side, and what a failed one printed is shown after.
import { spawn } from 'node:child_process'

import type { VerifyStep } from './types.ts'

import { loadProject } from './project.ts'
import { start, stop } from './serve.ts'

const { root, config } = await loadProject('kit-verify')
if (!config.verify?.length) {
  console.error('kit-verify: no `verify` steps in kit.config')
  process.exit(2)
}

const began = Date.now()
const seconds = (since: number) => `${Math.round((Date.now() - since) / 1000)} s`

function run(command: string, quiet: boolean) {
  const from = Date.now()
  const child = spawn(command, { cwd: root, shell: true, stdio: quiet ? 'pipe' : 'inherit' })
  let said = ''
  child.stdout?.on('data', (d) => (said += d))
  child.stderr?.on('data', (d) => (said += d))
  return new Promise<boolean>((done) =>
    child.on('close', (code) => {
      if (code !== 0 && said) console.log(said.trimEnd().split('\n').slice(-60).join('\n'))
      console.log(`kit-verify: ${code === 0 ? 'ok' : 'FAILED'}  ${command}  (${seconds(from)})`)
      done(code === 0)
    }),
  )
}

async function steps(list: VerifyStep[]): Promise<boolean> {
  for (const step of list) {
    if (typeof step === 'string') {
      if (!(await run(step, false))) return false
    } else if (Array.isArray(step)) {
      if ((await Promise.all(step.map((command) => run(command, true)))).includes(false))
        return false
    } else {
      const server = config.serve?.[step.serve]
      if (!server) {
        console.log(`kit-verify: FAILED, no server named ${step.serve} in \`serve\``)
        return false
      }
      try {
        await start(root, step.serve, server)
        if (!(await steps(step.run))) return false
      } catch (e) {
        console.log(`kit-verify: FAILED  ${(e as Error).message}`)
        return false
      } finally {
        await stop(root, step.serve)
      }
    }
  }
  return true
}

process.on('SIGINT', () => {})
const green = await steps(config.verify)
console.log(`kit-verify: ${green ? 'green' : 'FAILED'} in ${seconds(began)}`)
process.exit(green ? 0 : 1)
