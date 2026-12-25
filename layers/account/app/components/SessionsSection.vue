<script setup lang="ts">
import type { DeviceSession } from '#shared/types'

// Signed-in devices: see where you are logged in, end a session on another device, or sign out everywhere else.
const { t } = useI18n()
const sessions = useSessions()
const toast = useToast()
const showError = (e: unknown) => toast.add({ title: (e as Error).message, color: 'error' })
const rows = ref<DeviceSession[]>([])

async function load() {
  try {
    rows.value = await sessions.list()
  } catch (e) {
    showError(e)
  }
}
onMounted(load)
async function end(id: string) {
  try {
    await sessions.end(id)
    await load()
  } catch (e) {
    showError(e)
  }
}
async function endOthers() {
  try {
    await sessions.endOthers()
    await load()
  } catch (e) {
    showError(e)
  }
}
</script>

<template>
  <UCard data-testid="sessions-section">
    <h2 class="mb-1 font-semibold">{{ t('sessions.title') }}</h2>
    <p class="mb-3 text-sm text-muted">{{ t('sessions.help') }}</p>
    <ul class="divide-y divide-default text-sm">
      <li
        v-for="s in rows"
        :key="s.id"
        class="flex items-center justify-between gap-3 py-2"
        data-testid="session-row"
      >
        <div class="min-w-0">
          <p class="truncate">{{ s.userAgent || t('sessions.unknownDevice') }}</p>
          <p class="text-muted">{{ s.ip }} · {{ formatDateTime(s.lastSeen) }}</p>
        </div>
        <UBadge v-if="s.current" variant="subtle">{{ t('sessions.thisDevice') }}</UBadge>
        <UButton v-else size="xs" variant="ghost" color="error" @click="end(s.id)">{{
          t('sessions.end')
        }}</UButton>
      </li>
    </ul>
    <UButton
      v-if="rows.length > 1"
      class="mt-3"
      variant="outline"
      data-testid="sessions-end-others"
      @click="endOthers"
      >{{ t('sessions.endOthers') }}</UButton
    >
  </UCard>
</template>
