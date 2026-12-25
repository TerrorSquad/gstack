import { defineStore } from 'pinia'

import type { Profile } from '#shared/types'

export const useAuthStore = defineStore('auth', () => {
  // What this backend offers, so one set of pages serves them all.
  const can = {
    /** sign-up names an organisation, and data belongs to it */
    tenants: true,
    /** changing a password, or two-factor login, asks for the current password again */
    currentPassword: false,
    oauth: ['github', 'google'] as ('github' | 'google')[],
  }
  // useSupabaseUser() holds the JWT payload (sub = user id).
  const user = useSupabaseUser()
  const supabase = useSupabaseClient()

  // useState so SSR serialises the resolved profile into the payload — a plain
  // ref resets to null on the client before hydration middleware runs, racing
  // any page that reads the profile on mount.
  const profile = useState<Profile | null>('auth_profile', () => null)

  /** `fresh` reads it again, after something on it was changed. */
  async function ensureProfile({ fresh = false } = {}) {
    const authUserId = user.value?.sub
    if (!authUserId) {
      profile.value = null
      return null
    }
    if (!fresh && profile.value?.id === authUserId) {
      return profile.value
    }
    // profiles.id IS the auth user id (see handle_new_user trigger).
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUserId)
      .single()
    if (error || !data) {
      // a failed reread keeps what is already on screen
      if (profile.value?.id !== authUserId) profile.value = null
      return profile.value
    }
    profile.value = mapProfile(data)
    return profile.value
  }

  const role = computed(() => profile.value?.role ?? null)
  const isAuthenticated = computed(() => !!user.value)

  async function login(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    // useSupabaseUser() syncs via an onAuthStateChange listener that isn't
    // sequenced with signInWithPassword's promise, so sync it explicitly before
    // navigating or the next middleware run sees a stale "logged out" state.
    const { data } = await supabase.auth.getClaims()
    user.value = data?.claims ?? null
    await ensureProfile()
  }

  // Self-service tenant registration: signUp fires the handle_new_user trigger,
  // which creates a tenant from company_name and makes the registrant its admin.
  // Returns true if a session was issued (email confirmation off → logged in
  // now), false if the user must confirm their email before logging in.
  async function register(fullName: string, companyName: string, email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, company_name: companyName } },
    })
    if (error) throw error
    if (!data.session) return false
    const { data: claims } = await supabase.auth.getClaims()
    user.value = claims?.claims ?? null
    await ensureProfile()
    return true
  }

  async function resendConfirmation(email: string) {
    const { error } = await supabase.auth.resend({ type: 'signup', email })
    if (error) throw error
  }

  // Social sign-in. Redirects to the provider, then back to /dashboard where the
  // Supabase client exchanges the code and handle_new_user provisions the
  // tenant + profile. Providers must be enabled in supabase/config.toml.
  async function loginWithOAuth(provider: 'github' | 'google') {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/dashboard` },
    })
    if (error) throw error
  }

  // The steps of the auth pages. Each throws what the provider says.
  async function requestPasswordReset(email: string, redirectTo: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
    if (error) throw error
  }

  // A recovery link carries a token hash. Exchanging it here works in ANY browser (no PKCE verifier needed),
  // unlike the module's automatic ?code= exchange, which only succeeds in the browser that asked for the reset.
  async function openRecoveryLink(tokenHash: string) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' })
    if (error) throw error
  }

  // An invite link carries the session itself, in the address; the pkce client ignores it, so adopt it.
  async function adoptSession(accessToken: string, refreshToken: string) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    })
    if (error) throw error
  }

  async function updatePassword(password: string, _current?: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
  }

  // The second step of a two-factor login. With no verified authenticator there is nothing to check.
  async function verifyTotp(code: string) {
    const { data: factors } = await supabase.auth.mfa.listFactors()
    const totp = factors?.totp.find((f) => f.status === 'verified')
    if (!totp) return
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code })
    if (error) throw error
  }

  // Lost phone: a recovery code removes the authenticator. False when the code is not accepted.
  async function redeemRecoveryCode(code: string) {
    const { data, error } = await supabase.rpc('use_recovery_code', { p_code: code })
    if (error || !data) return false
    await supabase.auth.refreshSession()
    return true
  }

  /** Signed in with the password, but an authenticator is set up and has not been asked yet. */
  async function needsSecondFactor() {
    // left to the browser: the pages ask again there
    if (import.meta.server) return false
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    return data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
  }

  /** The database merges and checks the synced preferences; returns what it kept. */
  async function savePrefs(partial: Record<string, unknown>) {
    const { data, error } = await supabase.rpc(
      'set_ui_prefs' as never,
      { p_prefs: partial } as never,
    )
    if (error) throw error
    return data as Record<string, unknown> | null
  }

  async function logout() {
    clearDrafts()
    await supabase.auth.signOut()
    profile.value = null
  }

  return {
    can,
    user,
    profile,
    role,
    isAuthenticated,
    ensureProfile,
    login,
    loginWithOAuth,
    register,
    resendConfirmation,
    requestPasswordReset,
    openRecoveryLink,
    adoptSession,
    updatePassword,
    verifyTotp,
    redeemRecoveryCode,
    needsSecondFactor,
    savePrefs,
    logout,
  }
})
