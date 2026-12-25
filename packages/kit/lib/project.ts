// What both commands need: the repository they are in, its config and its files.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { Config } from './types.ts'

export const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 26 })
export const gitOk = (...args: string[]) => spawnSync('git', args, { stdio: 'ignore' }).status === 0
export const gitList = (...args: string[]) =>
  git(...args)
    .split('\0')
    .filter(Boolean)

/** Tracked and untracked files that are not ignored, and are still there. */
export const projectFiles = () =>
  gitList('ls-files', '-z', '-c', '-o', '--exclude-standard').filter((f) => existsSync(f))

/** Moves to the root of the repository and loads kit.config.mjs. */
export async function loadProject(command: string): Promise<{ root: string; config: Config }> {
  // Not to be carried into another repository by a test that a hook started.
  const index = process.env.GIT_INDEX_FILE
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE']) delete process.env[name]
  if (index) process.env.GIT_INDEX_FILE = resolve(index)
  process.chdir(git('rev-parse', '--show-toplevel').trim())
  const root = process.cwd()
  const file = ['kit.config.ts', 'kit.config.mjs']
    .map((name) => resolve(root, name))
    .find((f) => existsSync(f))
  if (!file) {
    console.error(`${command}: no kit.config.ts at the root of the repository`)
    process.exit(2)
  }
  return { root, config: (await import(pathToFileURL(file).href)).default }
}
