// Takes everything that needs a database out of a copy of the app, leaving a plain site. Lines that exist only for
// the data features sit between `strip:data` and `/strip:data` comments; whole files and layers are listed here.
// `pnpm check:no-data` proves the result still type-checks, builds and serves.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Layers that cannot exist without a database. */
export const DATA_LAYERS = [
  'supabase',
  'account',
  'admin',
  'billing',
  'notes',
  'feedback',
  'tour', // walks through the signed-in navigation
  'email', // nothing left that sends it
]

/** Files and folders of the root app, and around it, that go with them. */
export const DATA_FILES = [
  ...DATA_LAYERS.map((name) => `layers/${name}`),
  'app/layouts/default.vue',
  'app/middleware/auth.global.ts',
  'app/pages/auth',
  'app/pages/login.vue',
  'app/pages/register.vue',
  'app/pages/dashboard.vue',
  'app/components/AuthShell.vue',
  'app/components/NotificationBell.vue',
  'app/components/PasswordInput.vue',
  'app/composables/useUiPrefs.ts',
  'app/plugins/idleLogout.client.ts',
  'app/plugins/uiPrefs.client.ts',
  'app/utils/password.ts',
  'shared/types/database.types.ts',
  'supabase',
  'e2e',
  'playwright.config.ts',
  'playwright.prod.config.ts',
  'scripts/seed',
  'scripts/gen-auth-templates.ts',
  'scripts/regen-db-types.mjs',
]

/** Files that stay, with lines of their own to drop. */
export const MARKED_FILES = [
  'app/app.vue',
  'app/layouts/marketing.vue',
  'layers/marketing/app/pages/index.vue',
  'layers/marketing/app/pages/pricing.vue',
]

export function stripBlocks(source: string, tag: string): string {
  const open = new RegExp(`(//|<!--)\\s*strip:${tag}\\b`)
  const close = new RegExp(`(//|<!--)\\s*/strip:${tag}\\b`)
  let inside = false
  const kept = source.split('\n').filter((line) => {
    if (close.test(line)) {
      inside = false
      return false
    }
    if (open.test(line)) inside = true
    return !inside
  })
  if (inside) throw new Error(`a strip:${tag} block is never closed`)
  return kept.join('\n')
}

/** Removes `'./layers/<name>',` lines from a config's extends, and the comment lines right above each. */
export function dropLayers(config: string, names: string[]): string {
  const lines: string[] = []
  for (const line of config.split('\n')) {
    if (names.some((name) => line.trim() === `'./layers/${name}',`)) {
      while (lines.at(-1)?.trim().startsWith('//')) lines.pop()
    } else lines.push(line)
  }
  return lines.join('\n')
}

export function stripData(dir: string) {
  const edit = (file: string, change: (text: string) => string) =>
    writeFileSync(join(dir, file), change(readFileSync(join(dir, file), 'utf8')))
  for (const path of DATA_FILES) rmSync(join(dir, path), { recursive: true, force: true })
  for (const file of MARKED_FILES) edit(file, (text) => stripBlocks(text, 'data'))
  edit('nuxt.config.ts', (text) => dropLayers(text, DATA_LAYERS))
}
