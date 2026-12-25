<script setup lang="ts">
definePageMeta({ public: true, layout: 'marketing' })

const { t } = useI18n()
const { contactEmail } = useRuntimeConfig().public

useSeoMeta({ title: () => t('contact.title'), description: () => t('contact.body') })
</script>

<template>
  <article class="mx-auto max-w-3xl px-4 py-16 sm:px-6">
    <h1 class="font-heading text-3xl font-bold">{{ $t('contact.title') }}</h1>
    <p class="mt-4 text-toned">{{ $t('contact.body') }}</p>
    <UButton :to="`mailto:${contactEmail}`" external class="mt-6" icon="i-lucide-mail">
      {{ contactEmail }}
    </UButton>
    <!-- A business puts its registered name, address and number here and in the footer. -->
  </article>
</template>
