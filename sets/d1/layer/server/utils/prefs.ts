import { DEFAULT_UI_PREFS, normalizePrefs, type UiPrefs } from '../../../../app/utils/uiPrefs'

/** The changes, as sent; a key or value the app does not know is refused. */
export function checkedPrefs(changes: unknown): Record<string, unknown> {
  const entries = changes && typeof changes === 'object' ? Object.entries(changes) : []
  for (const [key, value] of entries)
    if (
      !(key in DEFAULT_UI_PREFS) ||
      normalizePrefs({ [key]: value })[key as keyof UiPrefs] !== value
    )
      throw createError({ statusCode: 400, message: `invalid preference ${key}` })
  return Object.fromEntries(entries)
}

// merged in the database: reading first and writing after loses one of two saves made at once
export const SAVE_PREFS =
  "update user set uiPrefs = json_patch(coalesce(nullif(uiPrefs, ''), '{}'), ?) where id = ? returning uiPrefs"
