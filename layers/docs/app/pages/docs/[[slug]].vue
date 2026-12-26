<script setup lang="ts">
import { marked } from 'marked'

import { guidePages } from '../../utils/guide'

// Help pages: Markdown files in layers/docs/content/<language>/. Add a file and it is in the list.
definePageMeta({ public: true, layout: 'marketing' })

// read at build time: no database, nothing fetched
const files = import.meta.glob<string>('../../../content/*/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const { locale } = useI18n()
const slug = (useRoute().params.slug as string) || 'index'
const pages = computed(() => guidePages(files, locale.value))
const page = computed(() => pages.value.find((p) => p.slug === slug))
if (!page.value) throw createError({ statusCode: 404, fatal: true })

// our own files from the repository, never anything a visitor wrote
const html = computed(() => marked.parse(page.value?.body ?? '', { async: false }))

// the first paragraph, without its Markdown marks
const description = computed(() =>
  page.value?.body
    .split('\n\n')
    .find((p) => p.trim() && !p.trim().startsWith('#'))
    ?.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim(),
)
useSeoMeta({ title: () => page.value?.title, description: () => description.value })
</script>

<template>
  <div class="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row">
    <nav :aria-label="$t('docs.pages')" class="md:w-48 md:shrink-0">
      <ul class="flex flex-col gap-1">
        <li v-for="p in pages" :key="p.slug">
          <NuxtLink
            :to="p.slug === 'index' ? '/docs' : `/docs/${p.slug}`"
            class="block rounded-md px-3 py-1.5 text-sm text-muted hover:text-default"
            exact-active-class="bg-elevated font-medium !text-default"
          >
            {{ p.title }}
          </NuxtLink>
        </li>
      </ul>
    </nav>
    <!-- eslint-disable-next-line vue/no-v-html -->
    <article class="guide max-w-2xl min-w-0 flex-1 text-toned" v-html="html" />
  </div>
</template>

<style scoped>
.guide :deep(h1) {
  font-family: var(--font-heading);
  font-size: 1.875rem;
  font-weight: 700;
  color: var(--ui-text-highlighted);
}
.guide :deep(h2) {
  margin-top: 2rem;
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.guide :deep(:where(p, ul, ol, pre, table)) {
  margin-top: 1rem;
  line-height: 1.7;
}
.guide :deep(ul) {
  list-style: disc;
  padding-left: 1.25rem;
}
.guide :deep(ol) {
  list-style: decimal;
  padding-left: 1.25rem;
}
.guide :deep(a) {
  text-decoration: underline;
}
.guide :deep(pre) {
  overflow-x: auto;
  border-radius: 0.5rem;
  background: var(--ui-bg-elevated);
  padding: 1rem;
}
.guide :deep(img) {
  max-width: 100%;
}
</style>
