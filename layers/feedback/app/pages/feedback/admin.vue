<script setup lang="ts">
import type { Feedback } from '#shared/types'

// Admin view of feedback. The backend decides which rows come back; the page-meta role gate is UX only. Reads via
// the same useFeedback().list() the composable exposes.
definePageMeta({ roles: ['admin'] })

const { t } = useI18n()
const { list, screenshot } = useFeedback()
const toast = useToast()

const shown = ref('')
const open = computed({ get: () => !!shown.value, set: () => (shown.value = '') })
async function show(id: string) {
  try {
    shown.value = await screenshot(id)
  } catch (error) {
    toast.add({ title: t(errorKey(error, 'common.loadError')), color: 'error' })
  }
}
useHead({ title: () => t('feedback.adminTitle') })

// Client-only: with some backends list() runs in the browser, which alone has the
// session on the client (not during SSR), same reason the admin users page
// uses useFetch. server:false avoids an empty SSR fetch getting cached.
const { data: items, pending } = await useAsyncData<Feedback[]>('admin-feedback', () => list(), {
  server: false,
})
</script>

<template>
  <UContainer class="py-8">
    <h1 class="text-2xl font-bold">{{ t('feedback.adminTitle') }}</h1>
    <p class="mt-1 text-sm text-muted">{{ t('feedback.adminSubtitle') }}</p>

    <div v-if="pending" class="mt-8 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="surface-border rounded-(--ui-radius) p-4">
        <USkeleton class="h-4 w-full" />
        <USkeleton class="mt-2 h-3 w-1/4" />
      </div>
    </div>
    <div
      v-else-if="!items?.length"
      class="mt-8 flex flex-col items-center gap-3 py-16 text-center text-muted"
    >
      <UIcon name="i-lucide-message-square" class="size-10" />
      <p>{{ t('feedback.adminEmpty') }}</p>
    </div>
    <div v-else v-auto-animate class="mt-8 flex flex-col gap-3">
      <div
        v-for="f in items"
        :key="f.id"
        class="surface-border rounded-(--ui-radius) p-4"
        data-testid="feedback"
      >
        <p class="whitespace-pre-line">{{ f.message }}</p>
        <p class="mt-2 flex gap-2 text-xs text-muted">
          <span>{{ formatDate(f.createdAt.slice(0, 10)) }}</span>
          <span v-if="f.page">· {{ f.page }}</span>
        </p>
        <details v-if="f.context" class="mt-2 text-xs text-muted">
          <summary>{{ t('feedback.details') }}</summary>
          <pre class="mt-1 whitespace-pre-wrap">{{ f.context }}</pre>
        </details>
        <UButton
          v-if="f.hasScreenshot"
          class="mt-2"
          size="sm"
          variant="outline"
          color="neutral"
          icon="i-lucide-image"
          @click="show(f.id)"
        >
          {{ t('feedback.showScreenshot') }}
        </UButton>
      </div>
    </div>
    <UModal v-model:open="open" :title="t('feedback.screenshotAlt')">
      <template #body>
        <img :src="shown" :alt="t('feedback.screenshotAlt')" class="w-full" />
      </template>
    </UModal>
  </UContainer>
</template>
