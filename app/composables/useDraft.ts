const PREFIX = 'draft:'

/**
 * Keeps what is typed, so a reload, a crash or a lost session does not lose it: in the browser only, under `name`.
 * Returns `clear`, for after a save or a discard. Signing out clears every draft (`clearDrafts`).
 */
export function useDraft(name: string, fields: Record<string, Ref<string>>) {
  const key = PREFIX + name
  const initial = Object.fromEntries(Object.entries(fields).map(([k, field]) => [k, field.value]))
  const clear = () => localStorage.removeItem(key)

  // after mount: the server does not have the draft, and a different first render breaks hydration
  onMounted(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>
      for (const [k, field] of Object.entries(fields)) {
        if (typeof kept[k] === 'string') field.value = kept[k]
      }
    } catch {
      clear()
    }
    watch(Object.values(fields), () => {
      const entries = Object.entries(fields).map(([k, field]) => [k, field.value] as const)
      if (entries.every(([k, value]) => value === initial[k])) clear()
      else
        try {
          localStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)))
        } catch {
          // storage is full or switched off: typing goes on, only the safety net is missing
        }
    })
  })

  return { clear }
}

/** The next person on this browser gets none of them. */
export function clearDrafts() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX)) localStorage.removeItem(key)
  }
}
