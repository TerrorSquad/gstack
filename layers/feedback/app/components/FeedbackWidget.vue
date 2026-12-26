<script setup lang="ts">
// The feedback button in the top bar and its form: words, an optional screenshot, and where it was seen. `pnpm inbox`
// reads what arrives. Shown when the subsystem is on and the person is signed in (a row needs a profile).
const { public: cfg } = useRuntimeConfig()
const auth = useAuthStore()
const { t, locale } = useI18n()
const route = useRoute()
const toast = useToast()
const { submit } = useFeedback()
const colorMode = useColorMode()

const open = useState('feedback-open', () => false)
const message = ref('')
const picture = ref('')
const sending = ref(false)
const draft = useDraft('feedback', { message })
const enabled = computed(() => cfg.feedbackEnabled && auth.isAuthenticated)

const fileInput = useTemplateRef('fileInput')
const capture = ref(false)
onMounted(() => (capture.value = canCapture()))

async function attach(file: Blob | undefined) {
  if (!file) return
  try {
    picture.value = await shrinkImage(file)
  } catch {
    toast.add({ title: t('feedback.notImage'), color: 'error' })
  }
}
const onFile = (event: Event) => attach((event.target as HTMLInputElement).files?.[0])
// pasted text carries no files and goes into the box as usual
const onPaste = (event: ClipboardEvent) => attach(event.clipboardData?.files[0])

async function shoot() {
  try {
    picture.value = await captureScreen(async () => {
      open.value = false
      // the form has to be gone from the frame
      await new Promise((done) => setTimeout(done, 400))
    })
  } catch {
    // the person declined the share
  }
  open.value = true
}

async function send() {
  if (!message.value.trim()) return
  sending.value = true
  try {
    await submit(message.value, route.fullPath.slice(0, 500), {
      screenshot: picture.value,
      context: reportContext({
        // strip:changelog
        version: String(cfg.version),
        // /strip:changelog
        screen: `${window.innerWidth}x${window.innerHeight}`,
        theme: colorMode.value,
        language: locale.value,
        browser: navigator.userAgent,
      }),
    })
    toast.add({ title: t('feedback.sent'), color: 'success' })
    message.value = ''
    picture.value = ''
    draft.clear()
    open.value = false
  } catch (error) {
    toast.add({ title: t(errorKey(error, 'feedback.error')), color: 'error' })
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <template v-if="enabled">
    <UButton
      icon="i-lucide-message-square"
      color="neutral"
      variant="ghost"
      :aria-label="t('feedback.open')"
      @click="open = true"
    >
      <span class="max-sm:hidden">{{ t('feedback.button') }}</span>
    </UButton>

    <UModal v-model:open="open" :title="t('feedback.title')" :description="t('feedback.hint')">
      <template #body>
        <div class="flex flex-col gap-4" @paste="onPaste">
          <UTextarea
            v-model="message"
            :rows="5"
            :maxlength="4000"
            :placeholder="t('feedback.placeholder')"
            :aria-label="t('feedback.title')"
            autofocus
          />
          <div v-if="picture" class="relative">
            <img
              :src="picture"
              :alt="t('feedback.screenshotAlt')"
              class="max-h-48 w-full rounded-(--ui-radius) border border-default object-contain"
            />
            <UButton
              size="xs"
              color="neutral"
              class="absolute top-2 right-2"
              icon="i-lucide-x"
              :aria-label="t('feedback.removeScreenshot')"
              @click="picture = ''"
            />
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton
              v-if="capture"
              variant="outline"
              color="neutral"
              icon="i-lucide-monitor"
              @click="shoot"
            >
              {{ t('feedback.capture') }}
            </UButton>
            <UButton
              variant="outline"
              color="neutral"
              icon="i-lucide-image"
              @click="fileInput?.click()"
            >
              {{ t('feedback.addImage') }}
            </UButton>
            <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onFile" />
          </div>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" color="neutral" @click="open = false">
              {{ t('common.cancel') }}
            </UButton>
            <UButton :loading="sending" :disabled="!message.trim()" @click="send">
              {{ t('feedback.send') }}
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </template>
</template>
