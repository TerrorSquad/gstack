<script setup lang="ts">
definePageMeta({ public: true, layout: false })

const auth = useAuthStore()
const { t } = useI18n()

const password = ref('')
const confirm = ref('')
const loading = ref(false)
const error = ref('')

// This page adopts a session from a recovery or invite link before the user
// can set a password. Two arrival shapes:
//  - Recovery: the email links to ?token_hash=…&type=recovery.
//    (Invite can't use this path: its {{ .TokenHash }} is the raw confirmation
//    token, not the SHA-256 OTP hash verifyOtp expects, so it always "expires".)
//  - Invite: issued server-side via .ConfirmationURL→/verify, so GoTrue
//    redirects with implicit-style #access_token hash tokens.
onMounted(async () => {
  const query = new URLSearchParams(window.location.search)
  const tokenHash = query.get('token_hash') ?? query.get('token')
  if (tokenHash) {
    try {
      await auth.openRecoveryLink(tokenHash)
      window.history.replaceState(null, '', window.location.pathname)
    } catch (e) {
      error.value = (e as Error).message // surface the real cause instead of a generic "expired" on submit
    }
    return
  }

  const params = new URLSearchParams(window.location.hash.slice(1))
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  if (accessToken && refreshToken) {
    try {
      await auth.adoptSession(accessToken, refreshToken)
      window.history.replaceState(null, '', window.location.pathname)
    } catch {
      // saving will then say the link did not work
    }
  }
})

async function submit() {
  error.value = ''
  if (password.value.length < PASSWORD_MIN) {
    error.value = t('setPassword.tooShort', { min: PASSWORD_MIN })
    return
  }
  if (password.value !== confirm.value) {
    error.value = t('setPassword.mismatch')
    return
  }
  loading.value = true
  try {
    await auth.updatePassword(password.value)
    await navigateTo('/dashboard')
  } catch (e) {
    // Most common cause: expired/invalid link → no session to update.
    error.value = t(errorKey(e, 'setPassword.error'))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AuthShell
    :heading="$t('setPassword.title')"
    :body="$t('setPassword.subtitle')"
    icon="i-lucide-key-round"
  >
    <form class="flex flex-col gap-4" @submit.prevent="submit">
      <UFormField :label="$t('setPassword.password')">
        <PasswordInput v-model="password" autocomplete="new-password" required />
      </UFormField>
      <UFormField :label="$t('setPassword.confirm')">
        <PasswordInput v-model="confirm" autocomplete="new-password" required />
      </UFormField>
      <UAlert v-if="error" color="error" :title="error" />
      <UButton type="submit" block size="lg" :loading="loading">
        {{ $t('setPassword.submit') }}
      </UButton>
    </form>
  </AuthShell>
</template>
