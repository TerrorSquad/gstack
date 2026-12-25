import { DEFAULT_UI_PREFS, normalizePrefs, type UiPrefs } from '../../../../app/utils/uiPrefs'

/** The stored preferences with `changes` on top; a key or value the app does not know is refused. */
export function mergePrefs(stored: string, changes: unknown): Record<string, unknown> {
  const entries = changes && typeof changes === 'object' ? Object.entries(changes) : []
  for (const [key, value] of entries)
    if (
      !(key in DEFAULT_UI_PREFS) ||
      normalizePrefs({ [key]: value })[key as keyof UiPrefs] !== value
    )
      throw createError({ statusCode: 400, message: `invalid preference ${key}` })
  return { ...JSON.parse(stored || '{}'), ...Object.fromEntries(entries) }
}
