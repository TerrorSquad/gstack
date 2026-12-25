// Who is signed in is known before the first route guard runs, on the server and in the browser.
export default defineNuxtPlugin(async () => {
  await useAuthStore().ensureProfile()
})
