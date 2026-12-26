// The errors a bug report carries along (app/utils/report.ts).
export default defineNuxtPlugin((nuxtApp) => {
  window.addEventListener('error', (event) => noteError(event.error ?? event.message))
  window.addEventListener('unhandledrejection', (event) => noteError(event.reason))
  nuxtApp.hook('vue:error', (error) => noteError(error))
})
