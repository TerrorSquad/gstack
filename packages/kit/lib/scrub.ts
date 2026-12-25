// What should not leave the building: secrets (gitleaks) and personal details, looked for by `kit-scrub` in a
// repository's history and by `kit-export` in a copy that is about to be made public.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export type Kind = 'email' | 'home path' | 'machine name' | 'word'

// Addresses that are nobody's, and things that only look like addresses (logo@2x.png).
const NOBODY =
  /[@.](example\.(com|org|net))$|@(users\.noreply\.github\.com|anthropic\.com|localhost)$|\.(test|invalid|example|png|jpe?g|gif|webp|avif|svg)$|^(git|noreply)@|^support@github\.com$/i
const PATTERNS: [Kind, RegExp][] = [
  ['email', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}(?![\w@])/g],
  // a home folder that names a person; `app/home/x` in a path is not one
  [
    'home path',
    /(?<![\w.-])\/(?:Users|home)\/(?!(?:runner|shared|you|me|user|name|app|node|builder|vscode|pptruser|pwuser|linuxbrew)\b)[A-Za-z0-9._-]+/gi,
  ],
  [
    'machine name',
    /\b[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*-(?:MacBook|MacMini|Mac-mini|iMac)[A-Za-z0-9-]*/g,
  ],
]

/** The project's own words to hide, one pattern a line, from a file git never sees (the `pii` check's file). */
export function hidden(root: string, file = '.pii'): RegExp[] {
  try {
    return readFileSync(join(root, file), 'utf8')
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'))
      .map((l) => new RegExp(l.trim(), 'gi'))
  } catch {
    return []
  }
}

export function personal(text: string, words: RegExp[], allow: RegExp[] = []) {
  const found: { kind: Kind; value: string }[] = []
  const look = (kind: Kind, pattern: RegExp) => {
    for (const [value] of text.matchAll(pattern))
      if (!(kind === 'email' && NOBODY.test(value)) && !allow.some((a) => a.test(value)))
        found.push({ kind, value })
  }
  for (const [kind, pattern] of PATTERNS) look(kind, pattern)
  for (const word of words) look('word', word)
  return found
}

/** Runs gitleaks, which keeps the secrets out of what it prints. A folder's own .gitleaks.toml applies. */
export function gitleaks(cwd: string, ...args: string[]): 'clean' | 'found' | 'missing' {
  const run = (command: string[]) =>
    spawnSync('gitleaks', command, { cwd, stdio: 'inherit' }).status
  // a version manager's shim can be on the PATH with no version behind it
  if (run(['version']) !== 0) return 'missing'
  // a code of its own for leaks: any other failure is a run that did not happen
  const status = run([...args, '--no-banner', '--redact', '--exit-code', '3', '.'])
  return status === 0 ? 'clean' : status === 3 ? 'found' : 'missing'
}
