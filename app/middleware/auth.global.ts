export default defineNuxtRouteMiddleware(async (to) => {
  if (to.meta.public) return

  const auth = useAuthStore()

  // Two-factor login comes before anything else (the backend enforces the same; this routes to the code prompt
  // instead of showing empty pages). Before the sign-in check: with some backends there is no session until then.
  if (import.meta.client && (await auth.needsSecondFactor())) {
    return to.path === '/auth/mfa' ? undefined : navigateTo('/auth/mfa')
  }
  // the server cannot see a half-done login, so the code prompt is left to the browser
  if (import.meta.server && to.path === '/auth/mfa') return

  if (!auth.isAuthenticated) {
    return navigateTo('/login')
  }

  await auth.ensureProfile()

  if (!auth.profile) {
    return navigateTo('/login')
  }

  if (to.meta.roles && !to.meta.roles.includes(auth.role!)) {
    return navigateTo('/dashboard')
  }
})
