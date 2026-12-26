<script setup lang="ts">
defineProps<{ items: { label?: string; kbds?: string[] }[] }>()
const open = defineModel<boolean>('open', { required: true })
const enabled = defineModel<boolean>('enabled', { required: true })
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('shortcuts.title')"
    :description="$t('shortcuts.description')"
  >
    <template #body>
      <dl class="flex flex-col gap-3">
        <div v-for="item in items" :key="item.label" class="flex justify-between gap-4">
          <dt>{{ item.label }}</dt>
          <dd class="flex gap-1">
            <UKbd v-for="key in item.kbds" :key="key" :value="key" />
          </dd>
        </div>
      </dl>
      <!-- keys without Ctrl or Cmd must be possible to turn off: speech input types them by accident -->
      <USwitch v-model="enabled" class="mt-6" :label="$t('shortcuts.enabled')" />
    </template>
  </UModal>
</template>
