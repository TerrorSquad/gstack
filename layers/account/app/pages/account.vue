<script setup lang="ts">
const auth = useAuthStore()
const account = useAccount()
const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

useHead({ title: () => t('nav.account') })

// --- Profile ---
const fullName = ref(auth.profile?.fullName ?? '')
const savingProfile = ref(false)
async function saveProfile() {
  savingProfile.value = true
  try {
    await account.saveName(fullName.value.trim())
    toast.add({ title: t('account.saved'), color: 'success' })
  } catch (error) {
    toast.add({ title: t(errorKey(error)), color: 'error' })
  } finally {
    savingProfile.value = false
  }
}

// --- Avatar ---
const uploading = ref(false)
async function onAvatarChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  uploading.value = true
  try {
    await account.uploadAvatar(file)
    toast.add({ title: t('account.avatarUpdated'), color: 'success' })
  } catch (error) {
    toast.add({ title: t(errorKey(error, 'account.avatarError')), color: 'error' })
  } finally {
    uploading.value = false
  }
}

// --- Security ---
const newEmail = ref('')
const savingEmail = ref(false)
async function updateEmail() {
  if (!newEmail.value.trim()) return
  savingEmail.value = true
  try {
    await account.changeEmail(newEmail.value.trim())
    toast.add({ title: t('account.emailUpdateSent'), color: 'success' })
    newEmail.value = ''
  } catch (error) {
    toast.add({ title: t(errorKey(error)), color: 'error' })
  } finally {
    savingEmail.value = false
  }
}

const currentPassword = ref('')
const password = ref('')
const confirmPassword = ref('')
const savingPassword = ref(false)
async function updatePassword() {
  if (password.value.length < PASSWORD_MIN) {
    toast.add({ title: t('account.passwordTooShort', { min: PASSWORD_MIN }), color: 'error' })
    return
  }
  if (password.value !== confirmPassword.value) {
    toast.add({ title: t('account.passwordMismatch'), color: 'error' })
    return
  }
  savingPassword.value = true
  try {
    await auth.updatePassword(password.value, currentPassword.value)
    toast.add({ title: t('account.passwordUpdated'), color: 'success' })
    currentPassword.value = ''
    password.value = ''
    confirmPassword.value = ''
  } catch (error) {
    toast.add({ title: t(errorKey(error)), color: 'error' })
  } finally {
    savingPassword.value = false
  }
}

// --- My data ---
const { notes, pending: loadingNotes } = useNotes()
// strip:feedback
const { list: listFeedback, screenshot: screenshotOf } = useFeedback()
// /strip:feedback

// add what you keep about a person here. An admin can read more than their own, so pick by owner.
async function exportData() {
  const mine = auth.profile?.id
  try {
    const data: Record<string, unknown> = {
      profile: auth.profile,
      notes: notes.value.filter((n) => n.userId === mine),
    }
    // strip:feedback
    data.feedback = await Promise.all(
      (await listFeedback())
        .filter((f) => f.userId === mine)
        .map(async (f) =>
          Object.assign(f, { screenshot: f.hasScreenshot ? await screenshotOf(f.id) : '' }),
        ),
    )
    // /strip:feedback
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      'my-data.json',
    )
  } catch (error) {
    toast.add({ title: t(errorKey(error)), color: 'error' })
  }
}

// --- Danger zone ---
const deleting = ref(false)
async function deleteAccount() {
  if (!(await confirm(t('account.deleteConfirm')))) return
  deleting.value = true
  try {
    await $fetch('/api/account/delete', { method: 'POST' })
    await auth.logout()
    window.location.assign('/')
  } catch (error) {
    toast.add({ title: t(errorKey(error)), color: 'error' })
    deleting.value = false
  }
}
</script>

<template>
  <UContainer class="max-w-2xl space-y-6 py-8">
    <h1 class="text-2xl font-bold">{{ $t('account.title') }}</h1>

    <!-- Profile -->
    <UCard>
      <template #header>
        <h2 class="font-semibold">{{ $t('account.profileSection') }}</h2>
      </template>
      <div class="flex items-center gap-4">
        <UAvatar
          :src="auth.profile?.avatarUrl ?? undefined"
          :alt="auth.profile?.fullName"
          size="xl"
        />
        <div>
          <label
            class="surface-border inline-flex cursor-pointer items-center gap-2 rounded-(--ui-radius) px-3 py-1.5 text-sm font-medium hover:bg-muted/40"
          >
            <UIcon name="i-lucide-upload" class="size-4" />
            {{ uploading ? $t('common.loading') : $t('account.changeAvatar') }}
            <input type="file" accept="image/*" class="hidden" @change="onAvatarChange" />
          </label>
        </div>
      </div>
      <form class="mt-6 flex flex-col gap-4" @submit.prevent="saveProfile">
        <UFormField :label="$t('account.fullName')">
          <UInput v-model="fullName" class="w-full" required />
        </UFormField>
        <UFormField :label="$t('account.role')">
          <UInput :model-value="t(`common.role.${auth.profile?.role}`)" disabled class="w-full" />
        </UFormField>
        <div>
          <UButton type="submit" :loading="savingProfile">{{ $t('common.save') }}</UButton>
        </div>
      </form>
    </UCard>

    <!-- Security -->
    <UCard>
      <template #header>
        <h2 class="font-semibold">{{ $t('account.security') }}</h2>
      </template>
      <form class="flex flex-col gap-4" @submit.prevent="updateEmail">
        <UFormField :label="$t('account.newEmail')" :help="auth.profile?.email ?? ''">
          <UInput v-model="newEmail" type="email" autocomplete="email" class="w-full" />
        </UFormField>
        <div>
          <UButton type="submit" variant="outline" color="neutral" :loading="savingEmail">
            {{ $t('account.updateEmail') }}
          </UButton>
        </div>
      </form>
      <form
        class="mt-6 flex flex-col gap-4 border-t border-default pt-6"
        @submit.prevent="updatePassword"
      >
        <UFormField v-if="auth.can.currentPassword" :label="$t('account.currentPassword')">
          <PasswordInput v-model="currentPassword" autocomplete="current-password" />
        </UFormField>
        <UFormField :label="$t('account.newPassword')">
          <PasswordInput v-model="password" autocomplete="new-password" />
        </UFormField>
        <UFormField :label="$t('account.confirmPassword')">
          <PasswordInput v-model="confirmPassword" autocomplete="new-password" />
        </UFormField>
        <div>
          <UButton type="submit" variant="outline" color="neutral" :loading="savingPassword">
            {{ $t('account.updatePassword') }}
          </UButton>
        </div>
      </form>
    </UCard>

    <PreferencesSection />
    <TwoFactorSection />
    <SessionsSection />

    <!-- My data -->
    <UCard>
      <template #header>
        <h2 class="font-semibold">{{ $t('account.dataSection') }}</h2>
      </template>
      <p class="mb-4 text-sm text-muted">{{ $t('account.exportDataHint') }}</p>
      <UButton
        variant="outline"
        color="neutral"
        icon="i-lucide-download"
        :loading="loadingNotes"
        @click="exportData"
        >{{ $t('account.exportData') }}</UButton
      >
    </UCard>

    <!-- Danger zone -->
    <UCard :ui="{ root: 'ring-1 ring-error/40' }">
      <template #header>
        <h2 class="font-semibold text-error">{{ $t('account.dangerZone') }}</h2>
      </template>
      <p class="text-sm text-muted">{{ $t('account.deleteWarning') }}</p>
      <UButton color="error" class="mt-4" :loading="deleting" @click="deleteAccount">
        {{ $t('account.deleteAccount') }}
      </UButton>
    </UCard>
  </UContainer>
</template>
