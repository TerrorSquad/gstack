// A throwaway git repository for the tests.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after } from 'node:test'

const made: string[] = []
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })))

export function write(dir: string, path: string, text: string) {
  mkdirSync(dirname(join(dir, path)), { recursive: true })
  writeFileSync(join(dir, path), text)
}

/** A repo holding `files` in one commit on main. */
export type Repo = ReturnType<typeof repo>

export function repo(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'kit-'))
  made.push(dir)
  for (const [path, text] of Object.entries(files)) write(dir, path, text)
  const git = (...a: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@t',
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'tag.gpgsign=false',
        ...a,
      ],
      {
        cwd: dir,
        encoding: 'utf8',
      },
    )
  git('init', '-q', '-b', 'main')
  git('add', '-A')
  git('commit', '-qm', 'base')
  return { dir, git, write: (path: string, text: string) => write(dir, path, text) }
}
