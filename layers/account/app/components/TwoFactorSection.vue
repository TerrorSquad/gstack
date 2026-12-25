<script setup lang="ts">
// Two-factor login with an authenticator app (TOTP): enable by scanning a QR code and confirming one code; disable.
const { t } = useI18n()
const toast = useToast()
const twoFactor = useTwoFactor()
const auth = useAuthStore()
// asked for again by backends that want it before two-factor login is changed
const password = ref('')
const factorId = ref<string | null>(null) // verified factor
const pending = ref<{ id: string; qr: string; secret: string } | null>(null)
const code = ref('')
const busy = ref(false)
const error = ref('')
const codesLeft = ref(0)
const freshCodes = ref<string[]>([])
const message = (e: unknown) => (e as Error).message

async function load() {
  factorId.value = await twoFactor.verifiedFactorId()
  if (factorId.value) codesLeft.value = await twoFactor.recoveryCodesLeft()
}
// Ten one-time codes for when the phone is lost.
async function newCodes() {
  try {
    freshCodes.value = await twoFactor.newRecoveryCodes(password.value)
    codesLeft.value = freshCodes.value.length
  } catch (e) {
    error.value = message(e)
  }
}
onMounted(load)

async function start() {
  error.value = ''
  try {
    pending.value = await twoFactor.enroll(password.value)
  } catch (e) {
    error.value = message(e)
  }
}
async function confirm() {
  if (!pending.value) return
  busy.value = true
  error.value = ''
  try {
    freshCodes.value = await twoFactor.confirm(pending.value.id, code.value.trim())
  } catch {
    error.value = t('mfa.wrongCode')
    return
  } finally {
    busy.value = false
  }
  pending.value = null
  code.value = ''
  await load()
  toast.add({ title: t('mfa.enabled'), color: 'success' })
}
async function disable() {
  if (!factorId.value) return
  try {
    await twoFactor.disable(factorId.value, password.value)
  } catch (e) {
    error.value = message(e)
    return
  }
  await load()
  toast.add({ title: t('mfa.disabled'), color: 'success' })
}
</script>

<template>
  <UCard data-testid="mfa-section">
    <h2 class="mb-1 font-semibold">{{ t('mfa.sectionTitle') }}</h2>
    <p class="mb-3 text-sm text-muted">{{ t('mfa.sectionBody') }}</p>
    <UFormField
      v-if="auth.can.currentPassword && !pending"
      :label="t('account.currentPassword')"
      class="mb-3 max-w-xs"
    >
      <PasswordInput
        v-model="password"
        autocomplete="current-password"
        data-testid="mfa-password"
      />
    </UFormField>
    <div v-if="factorId" class="flex items-center gap-3">
      <UBadge color="success" variant="subtle" icon="i-lucide-shield-check" data-testid="mfa-on">{{
        t('mfa.on')
      }}</UBadge>
      <UButton
        variant="outline"
        color="error"
        size="sm"
        data-testid="mfa-disable"
        @click="disable"
        >{{ t('mfa.disable') }}</UButton
      >
    </div>
    <div v-if="factorId" class="mt-4 border-t border-default pt-3">
      <p class="text-sm">{{ t('mfa.recoveryLeft', { n: codesLeft }) }}</p>
      <UButton
        class="mt-2"
        size="sm"
        variant="outline"
        icon="i-lucide-key-round"
        data-testid="mfa-new-codes"
        @click="newCodes"
        >{{ t('mfa.recoveryNew') }}</UButton
      >
      <div v-if="freshCodes.length" class="mt-3">
        <p class="mb-2 text-sm text-warning">{{ t('mfa.recoverySave') }}</p>
        <ul class="grid grid-cols-2 gap-1 font-mono text-sm" data-testid="mfa-codes">
          <li v-for="c in freshCodes" :key="c">{{ c }}</li>
        </ul>
      </div>
    </div>
    <div v-else-if="pending" class="flex flex-col gap-3">
      <p class="text-sm">{{ t('mfa.scan') }}</p>
      <img :src="pending.qr" alt="" class="size-40 rounded bg-white p-2" />
      <p class="text-xs text-muted">
        {{ t('mfa.orSecret') }} <code data-testid="mfa-secret">{{ pending.secret }}</code>
      </p>
      <div class="flex items-end gap-2">
        <UFormField :label="t('mfa.code')"
          ><UInput v-model="code" inputmode="numeric" maxlength="6" data-testid="mfa-enroll-code"
        /></UFormField>
        <UButton
          :loading="busy"
          :disabled="code.trim().length !== 6"
          data-testid="mfa-confirm"
          @click="confirm"
          >{{ t('mfa.confirm') }}</UButton
        >
      </div>
    </div>
    <UButton
      v-else
      variant="outline"
      icon="i-lucide-shield-plus"
      data-testid="mfa-enable"
      @click="start"
      >{{ t('mfa.enable') }}</UButton
    >
    <UAlert v-if="error" class="mt-3" color="error" :title="error" />
  </UCard>
</template>
