// Starts a project's server in the background, waits until it answers, and stops it with everything it started.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import type { Server } from './types.ts'

const folder = (root: string) => join(root, 'node_modules/.cache/kit-serve')
const notes = (root: string, name: string) => join(folder(root), `${name}.json`)

/** When a process started, or '' when there is none with that id. */
function since(pid: number) {
  try {
    return execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

/** The HTTP status of an answer, 0 for none. A first request can hang while a dev server compiles. */
const status = (url: string, patience: number) =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(patience) }).then(
    (r) => r.status,
    () => 0,
  )

const alive = (group: number) => {
  try {
    return process.kill(-group, 0)
  } catch {
    return false
  }
}

/** Stops the server this repository started under that name, its whole process group. */
export async function stop(root: string, name: string) {
  const file = notes(root, name)
  if (!existsSync(file)) return false
  const was = JSON.parse(readFileSync(file, 'utf8')) as { pid: number; since: string }
  rmSync(file)
  // A process id is used again in time: never kill what was not started here.
  const now = since(was.pid)
  if ((now && now !== was.since) || !alive(was.pid)) return false
  process.kill(-was.pid, 'SIGTERM')
  for (let i = 0; i < 50 && alive(was.pid); i++) await sleep(100)
  if (alive(was.pid)) process.kill(-was.pid, 'SIGKILL')
  return true
}

export async function start(root: string, name: string, server: Server) {
  await stop(root, name)
  if (await status(server.url, 2000))
    throw new Error(`${server.url} already answers, from a server not started here: stop it first`)
  for (const dir of server.clear ?? []) rmSync(join(root, dir), { recursive: true, force: true })
  mkdirSync(folder(root), { recursive: true })
  const log = join(folder(root), `${name}.log`)
  const out = openSync(log, 'w')
  const child = spawn(server.run, {
    cwd: root,
    shell: true,
    detached: true,
    stdio: ['ignore', out, out],
    env: { ...process.env, ...server.env },
  })
  let exited = false
  child.on('exit', () => (exited = true))
  child.unref()
  writeFileSync(notes(root, name), JSON.stringify({ pid: child.pid, since: since(child.pid!) }))
  const until = Date.now() + (server.wait ?? 180) * 1000
  while (Date.now() < until && !exited) {
    const code = await status(server.url, 30_000)
    if (code && code < 500) return log
    await sleep(300)
  }
  await stop(root, name)
  const said = readFileSync(log, 'utf8').trimEnd().split('\n').slice(-20).join('\n')
  throw new Error(`${name} did not answer at ${server.url}. The end of its output:\n${said}`)
}
