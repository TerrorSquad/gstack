import { normalizePrefs, type UiPrefs } from '~/utils/uiPrefs'

// Synced user preferences: read from the profile, written through set_ui_prefs, applied at once.
export function useUiPrefs() {
  const auth = useAuthStore()
  const prefs = computed<UiPrefs>(() => normalizePrefs(auth.profile?.uiPrefs))

  async function patch(partial: Partial<UiPrefs>) {
    if (!auth.profile) return
    // optimistic: the UI follows immediately, the server merges and validates
    auth.profile = { ...auth.profile, uiPrefs: { ...auth.profile.uiPrefs, ...partial } }
    const kept = await auth.savePrefs(partial)
    if (auth.profile && kept) auth.profile = { ...auth.profile, uiPrefs: kept }
  }
  return { prefs, patch }
}
