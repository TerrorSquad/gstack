// Rewrites locale files as flat, sorted JSON, so that two branches adding keys rarely meet. For a pre-commit hook:
//   kit-flatten-json i18n/locales/*.json
import { readFileSync, writeFileSync } from 'node:fs'

import { flatten } from './checks.ts'

for (const path of process.argv.slice(2).filter((p) => p.endsWith('.json'))) {
  const raw = readFileSync(path, 'utf8')
  let data
  try {
    data = JSON.parse(raw)
  } catch (error) {
    console.error(`kit-flatten-json: ${path}: ${(error as Error).message}`)
    process.exitCode = 1
    continue
  }
  const flat = flatten(data)
  const sorted = Object.fromEntries(
    Object.keys(flat)
      .toSorted()
      .map((key) => [key, flat[key]]),
  )
  const text = `${JSON.stringify(sorted, null, 2)}\n`
  if (text !== raw) writeFileSync(path, text)
}
