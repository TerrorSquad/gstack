<script setup lang="ts">
import type { ApiKey } from '#shared/types'

// API keys for integrations: a read-only REST API at /api/v1 (layers/supabase/server/api/v1). The key is shown once.
const { t } = useI18n()
const apiKeys = useApiKeys()
const toast = useToast()
const showError = (e: unknown) => toast.add({ title: (e as Error).message, color: 'error' })
const rows = ref<ApiKey[]>([])
const name = ref('')
const fresh = ref('')

async function load() {
  try {
    rows.value = await apiKeys.list()
  } catch (e) {
    showError(e)
  }
}
onMounted(load)
async function create() {
  try {
    fresh.value = await apiKeys.create(name.value)
    name.value = ''
    await load()
  } catch (e) {
    showError(e)
  }
}
async function revoke(id: string) {
  try {
    await apiKeys.revoke(id)
    await load()
  } catch (e) {
    showError(e)
  }
}
const when = (v: string | null) => formatDateTime(v)
</script>

<template>
  <UCard data-testid="api-keys">
    <h2 class="mb-1 font-semibold">{{ t('apiKeys.title') }}</h2>
    <p class="mb-3 text-sm text-muted">{{ t('apiKeys.help') }} <code>/api/v1/notes</code></p>
    <form class="flex gap-2" @submit.prevent="create">
      <UInput
        v-model="name"
        :placeholder="t('apiKeys.name')"
        :aria-label="t('apiKeys.name')"
        class="flex-1"
        data-testid="api-key-name"
      />
      <UButton
        type="submit"
        icon="i-lucide-key-round"
        :disabled="!name.trim()"
        data-testid="api-key-create"
        >{{ t('apiKeys.create') }}</UButton
      >
    </form>
    <UAlert
      v-if="fresh"
      class="mt-3"
      color="warning"
      variant="subtle"
      :title="t('apiKeys.copyNow')"
    >
      <template #description
        ><code class="break-all" data-testid="api-key-value">{{ fresh }}</code></template
      >
    </UAlert>
    <ul class="mt-3 divide-y divide-default text-sm">
      <li v-for="k in rows" :key="k.id" class="flex items-center gap-3 py-2">
        <div class="min-w-0 flex-1">
          <p>
            {{ k.name }} <code class="text-muted">{{ k.prefix }}…</code>
          </p>
          <p class="text-muted">{{ t('apiKeys.lastUsed') }}: {{ when(k.lastUsedAt) }}</p>
        </div>
        <UBadge v-if="k.revokedAt" color="neutral" variant="subtle">{{
          t('apiKeys.revoked')
        }}</UBadge>
        <UButton v-else size="xs" variant="ghost" color="error" @click="revoke(k.id)">{{
          t('apiKeys.revoke')
        }}</UButton>
      </li>
    </ul>
  </UCard>
</template>
