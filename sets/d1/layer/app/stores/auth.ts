import { defineStore } from 'pinia'

import type { Profile } from '#shared/types'

export const useAuthStore = defineStore('auth', () => {
  // What this backend offers, so one set of pages serves them all.
  const can = {
    tenants: false,
    currentPassword: true,
    oauth: String(useRuntimeConfig().public.oauth)
      .split(',')
      .filter((p) => p === 'github' || p === 'google') as ('github' | 'google')[],
  }

  const request = useRequestFetch()
  // Set between the password and the code of a two-factor login, for as long as Better Auth waits for the code. A
  // cookie, so the server too knows to ask for it. It only picks the page: there is no session yet.
  const halfway = useCookie<number | null>('second-factor', { maxAge: 600, sameSite: 'lax' })
  const profile = useState<Profile | null>('auth_profile', () => null)
  // the token of a password reset link, until the new password is saved
  const recovery = useState('auth_recovery', () => '')

  /** `fresh` reads it again, after something on it was changed. */
  async function ensureProfile({ fresh = false } = {}) {
    if (!fresh && profile.value) return profile.value
    // a failed reread keeps what is already on screen
    profile.value = await request<Profile | null>('/api/me').then(
      (me) => me || null,
      () => profile.value,
    )
    return profile.value
  }

  const role = computed(() => profile.value?.role ?? null)
  const isAuthenticated = computed(() => !!profile.value)

  async function signedIn() {
    halfway.value = null
    await ensureProfile({ fresh: true })
  }

  async function login(email: string, password: string) {
    const data = await unwrap(authClient.signIn.email({ email, password }))
    // two-factor login: there is no session until the code is given
    if ('twoFactorRedirect' in data && data.twoFactorRedirect) halfway.value = 1
    else await signedIn()
  }

  async function register(
    fullName: string,
    _organisation: string,
    email: string,
    password: string,
  ) {
    await unwrap(authClient.signUp.email({ name: fullName, email, password }))
    await signedIn()
    return true
  }

  /** Nothing to resend: an account works as soon as it is made. */
  async function resendConfirmation(_email: string) {}

  async function loginWithOAuth(provider: 'github' | 'google') {
    await unwrap(
      authClient.signIn.social({ provider, callbackURL: '/dashboard', errorCallbackURL: '/login' }),
    )
  }

  async function requestPasswordReset(email: string, redirectTo: string) {
    await unwrap(authClient.requestPasswordReset({ email, redirectTo }))
  }

  async function openRecoveryLink(token: string) {
    recovery.value = token
  }

  /** Invites come with organisations, which this backend does not have. */
  async function adoptSession(_accessToken: string, _refreshToken: string) {
    throw new Error('invite links are not used here')
  }

  async function updatePassword(password: string, current?: string) {
    if (recovery.value) {
      await unwrap(authClient.resetPassword({ newPassword: password, token: recovery.value }))
      recovery.value = ''
      return
    }
    await unwrap(
      authClient.changePassword({
        newPassword: password,
        currentPassword: current ?? '',
        revokeOtherSessions: true,
      }),
    )
  }

  async function verifyTotp(code: string) {
    await unwrap(authClient.twoFactor.verifyTotp({ code }))
    await signedIn()
  }

  /** Lost phone: a recovery code signs in and removes the authenticator. False when the code is not accepted. */
  async function redeemRecoveryCode(code: string) {
    try {
      await $fetch('/api/two-factor/recover', { method: 'POST', body: { code } })
    } catch {
      return false
    }
    await signedIn()
    return true
  }

  /** Signed in with the password, but the code has not been given yet. */
  async function needsSecondFactor() {
    return !profile.value && !!halfway.value
  }

  /** The server merges and checks the preferences; returns what it kept. */
  async function savePrefs(partial: Record<string, unknown>) {
    return await $fetch<Record<string, unknown>>('/api/prefs', { method: 'POST', body: partial })
  }

  async function logout() {
    clearDrafts()
    halfway.value = null
    await authClient.signOut()
    profile.value = null
  }

  return {
    can,
    user: profile,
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
