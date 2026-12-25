<script setup lang="ts">
const { locale } = useI18n()
const { accent } = useAccent()
const { font } = useFont()
const display = useDisplay()

// Canonical URL for every page (SEO): origin + path, no query/hash. A page generated ahead of time is requested from
// the machine that generates it, so there the configured address is the origin.
const requestUrl = useRequestURL()
const origin = import.meta.prerender ? useSiteConfig().url : requestUrl.origin
const canonical = computed(() => new URL(requestUrl.pathname, origin).href)

// a11y: <html lang> (html-has-lang) and a default document <title>
// (document-title). titleTemplate applies the app name to every page, and
// pages that set their own title get " · GStack" appended.
useHead({
  htmlAttrs: {
    lang: () => (locale.value === 'en' ? 'en' : 'sr-Latn'),
    'data-accent': () => accent.value,
    'data-font': () => font.value,
    'data-text-size': () => display.textSize.value.value,
    'data-motion': () => display.motion.value.value,
    'data-contrast': () => display.contrast.value.value,
  },
  title: 'GStack',
  titleTemplate: (title) => (title && title !== 'GStack' ? `${title} · GStack` : 'GStack'),
  link: [
    { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
    { rel: 'canonical', href: canonical },
  ],
})

// Site-wide default OG image: nuxt-og-image renders one per page from its <title>
// + site.name, so social/link previews work with zero art. Uses the ejected
// template at app/components/OgImage/NuxtSeo.satori.vue (community templates must
// be ejected to render in production). Override per page with
// defineOgImage('NuxtSeoSatori', { title, description }), or point at a
// static (e.g. AI-generated) image via defineOgImage({ url: '/og/home.png' }) —
// drop the file in public/og/.
defineOgImage('NuxtSeoSatori')
</script>

<template>
  <UApp :locale="UI_LOCALES[locale as 'en' | 'sr']">
    <!-- a button whose click is still working shows it and cannot be clicked again -->
    <UTheme :props="{ button: { loadingAuto: true } }">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </UTheme>
    <!-- strip:data -->
    <!-- strip:feedback -->
    <FeedbackWidget />
    <!-- /strip:feedback -->
    <!-- /strip:data -->
  </UApp>
</template>
