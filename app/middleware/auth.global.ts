export default defineNuxtRouteMiddleware(async (to) => {
  if (to.meta.public) return
  // no such page: say so, instead of sending the visitor to sign in
  if (!to.matched.length) return

  const auth = useAuthStore()

  // Two-factor login comes before anything else (the backend enforces the same; this routes to the code prompt
  // instead of showing empty pages). Before the sign-in check: with some backends there is no session until then.
  if (await auth.needsSecondFactor()) {
    return to.path === '/auth/mfa' ? undefined : navigateTo('/auth/mfa')
  }
  // a server that cannot see a half-done login leaves the code prompt to the browser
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
