import { posthog, type PostHog } from 'posthog-js'

// Initializes PostHog in the browser when the analytics subsystem is enabled and
// a key is set. No-ops otherwise (zero-config template still runs). Client-only —
// PostHog is a browser SDK; server events aren't captured (add posthog-node if
// you need them). Exposes $posthog for useFeatureFlag() and manual capture.
export default defineNuxtPlugin(() => {
  const { posthog: cfg } = useRuntimeConfig().public

  if (!cfg.enabled || !cfg.key) {
    // Provide a null so consumers can guard without optional chaining everywhere.
    return { provide: { posthog: null as typeof posthog | null } }
  }

  posthog.init(cfg.key, {
    // left empty in `.env`, the setting arrives as an empty string and not as its default
    api_host: cfg.host || 'https://us.i.posthog.com',
    // We drive pageviews off vue-router below, so PostHog's own is off.
    capture_pageview: false,
    // Replay is opt-in (privacy + cost). PostHog only records when this is true.
    disable_session_recording: !cfg.sessionReplay,
    // Nothing stored on the device, so no consent banner is needed. A visitor is new after each reload; to follow
    // one across visits, ask for consent first and then change this.
    persistence: 'memory',
    // it records the text of what was clicked, which here is often the person's own data
    autocapture: false,
    // Invite, reset and sign-in links carry tokens in the address. These two apply to every request the library
    // makes, the feature-flag one included, which `before_send` never sees.
    disable_capture_url_hashes: true,
    mask_personal_data_properties: true,
    custom_personal_data_properties: [
      'code',
      'token',
      'token_hash',
      'access_token',
      'refresh_token',
    ],
  })

  // Capture SPA navigations as pageviews.
  const router = useRouter()
  router.afterEach((to) => {
    posthog.capture('$pageview', { $current_url: to.path })
  })

  return { provide: { posthog: posthog as typeof posthog | null } }
})

// Nuxt 4.6 no longer infers a layer plugin's `provide` for useNuxtApp(); declare it.
declare module '#app' {
  interface NuxtApp {
    $posthog: PostHog | null
  }
}
