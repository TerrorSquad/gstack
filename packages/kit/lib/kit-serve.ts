// Runs a server from `serve` in kit.config.
//   kit-serve start <name>            (re)starts it and leaves it running
//   kit-serve stop <name>
//   kit-serve <name> -- <command...>  starts it, runs the command, stops it
import { spawnSync } from 'node:child_process'

import { loadProject } from './project.ts'
import { start, stop } from './serve.ts'

const args = process.argv.slice(2)
const action = args[0] === 'start' || args[0] === 'stop' ? args.shift()! : 'run'
const name = args.shift()
const command = args[0] === '--' ? args.slice(1) : args

const { root, config } = await loadProject('kit-serve')
const server = name ? config.serve?.[name] : undefined
if (!server || (action === 'run' && !command.length)) {
  const names = Object.keys(config.serve ?? {}).join(', ') || 'none'
  console.error(
    `usage: kit-serve start|stop <name>, or kit-serve <name> -- <command>. Servers: ${names}`,
  )
  process.exit(2)
}

if (action === 'stop') {
  console.log(`kit-serve: ${name}: ${(await stop(root, name!)) ? 'stopped' : 'was not running'}`)
} else {
  try {
    const log = await start(root, name!, server)
    console.error(`kit-serve: ${name} answers at ${server.url} (its output: ${log})`)
  } catch (e) {
    console.error(`kit-serve: ${(e as Error).message}`)
    process.exit(1)
  }
  if (action === 'run') {
    // Ctrl+C reaches the command too; stay alive to stop the server after it.
    process.on('SIGINT', () => {})
    const { status } = spawnSync(command[0]!, command.slice(1), { stdio: 'inherit' })
    await stop(root, name!)
    process.exit(status ?? 1)
  }
}
