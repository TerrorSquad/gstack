export default defineNuxtConfig({
  // "Capture screen" in the form: nuxt-security forbids screen capture unless a page is allowed its own
  security: { headers: { permissionsPolicy: { 'display-capture': ['self'] } } },
})
