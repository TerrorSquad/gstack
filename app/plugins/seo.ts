import { InferSeoMetaPlugin } from '@unhead/vue/plugins'

// og:title and og:description from each page's title and description: what a shared link shows.
export default defineNuxtPlugin(() => {
  injectHead().use(InferSeoMetaPlugin())
})
