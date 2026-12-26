<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const auth = useAuthStore()
const role = computed(() => auth.role)
const { t, locale } = useI18n()
const lang = useLang()
const route = useRoute()
// strip:changelog
const { version } = useRuntimeConfig().public
// /strip:changelog
// strip:notifications
const { notificationsEnabled } = useRuntimeConfig().public
// /strip:notifications

async function logout() {
  await auth.logout()
  // Full document load (not client-side nav) so all in-memory state is wiped
  // before the next user logs in on the same tab.
  window.location.assign('/login')
}

const links = computed<NavigationMenuItem[]>(() => {
  const items: NavigationMenuItem[] = [
    { label: t('nav.dashboard'), icon: 'i-lucide-layout-dashboard', to: '/dashboard' },
    { label: t('nav.notes'), icon: 'i-lucide-notebook-pen', to: '/notes' },
  ]
  if (role.value === 'admin') {
    // strip:admin
    items.push({ label: t('nav.admin'), icon: 'i-lucide-shield', to: '/admin' })
    // /strip:admin
    // strip:billing
    items.push({ label: t('nav.billing'), icon: 'i-lucide-credit-card', to: '/billing' })
    // /strip:billing
    // strip:feedback
    if (useRuntimeConfig().public.feedbackEnabled) {
      items.push({
        label: t('nav.feedback'),
        icon: 'i-lucide-message-square',
        to: '/feedback/admin',
      })
    }
    // /strip:feedback
  }
  return items
})

const colorMode = useColorMode()
function toggleColorMode() {
  colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark'
}

const themeItem = computed<NavigationMenuItem[]>(() => [
  {
    label: colorMode.value === 'dark' ? t('theme.light') : t('theme.dark'),
    icon: colorMode.value === 'dark' ? 'i-lucide-sun' : 'i-lucide-moon',
    onSelect: toggleColorMode,
  },
])

const localeItem = computed<NavigationMenuItem[]>(() => [
  {
    label: locale.value === 'sr' ? 'English' : 'Srpski',
    icon: 'i-lucide-languages',
    onSelect: () => lang.set(lang.other.value),
  },
])

const accountItem = computed<NavigationMenuItem[]>(() => [
  { label: t('nav.account'), icon: 'i-lucide-user-cog', to: '/account' },
  // strip:docs
  { label: t('nav.help'), icon: 'i-lucide-circle-help', to: '/docs' },
  // /strip:docs
])

// One list for Ctrl/Cmd+K, the keys and their help: the same entries as the sidebar, so a new page is added to all
// at once
const GO: Record<string, string[]> = {
  '/dashboard': ['g', 'd'],
  '/notes': ['g', 'n'],
  '/account': ['g', 'a'],
}
const command = ({ label, icon, to, onSelect }: NavigationMenuItem) => ({
  label,
  icon,
  to,
  onSelect,
  kbds: typeof to === 'string' ? GO[to] : undefined,
})
const helpOpen = ref(false)
// strip:feedback
const { feedbackEnabled } = useRuntimeConfig().public
const feedbackOpen = useState('feedback-open', () => false)
// /strip:feedback
const commands = computed(() => [
  {
    id: 'pages',
    label: t('palette.pages'),
    items: [...links.value, ...accountItem.value].map(command),
  },
  {
    id: 'actions',
    label: t('palette.actions'),
    items: [
      { label: t('notes.new'), icon: 'i-lucide-plus', to: '/notes/new', kbds: ['n'] },
      {
        label: t('shortcuts.title'),
        icon: 'i-lucide-keyboard',
        kbds: ['?'],
        onSelect: () => (helpOpen.value = true),
      },
      // strip:feedback
      ...(feedbackEnabled
        ? [
            {
              label: t('feedback.open'),
              icon: 'i-lucide-message-square',
              kbds: ['f'],
              onSelect: () => (feedbackOpen.value = true),
            },
          ]
        : []),
      // /strip:feedback
      ...themeItem.value.map(command),
      ...localeItem.value.map(command),
      { label: t('nav.logout'), icon: 'i-lucide-log-out', onSelect: logout },
    ],
  },
])

const keyed = computed(() => commands.value.flatMap((g) => g.items).filter((i) => i.kbds))
const listedKeys = computed(() => [
  { label: t('palette.open'), kbds: ['meta', 'k'] },
  ...keyed.value,
])
const keysOn = useCookie<boolean>('shortcuts', { default: () => true, maxAge: 60 * 60 * 24 * 365 })
defineShortcuts(
  computed(() =>
    Object.fromEntries(
      keyed.value.map((item) => [
        item.kbds!.join('-'),
        () => {
          // never from under an open dialog: its question would be left unanswered
          if (!keysOn.value || document.querySelector('[role="dialog"]')) return
          if ('onSelect' in item && item.onSelect) item.onSelect(new Event('select'))
          else if (item.to) void navigateTo(item.to)
        },
      ]),
    ),
  ),
)

const pageTitle = computed(() => {
  const match = [...links.value, ...accountItem.value]
    .filter((l) => typeof l.to === 'string' && route.path.startsWith(l.to))
    .toSorted((a, b) => (b.to as string).length - (a.to as string).length)[0]
  return match?.label ?? t('nav.brand')
})
</script>

<template>
  <UDashboardGroup unit="rem">
    <UDashboardSidebar collapsible :default-size="16" :min-size="16" :max-size="16">
      <template #header="{ collapsed }">
        <NuxtLink
          v-if="!collapsed"
          to="/dashboard"
          class="flex min-w-0 flex-1 items-center gap-2 font-bold"
        >
          <AppLogo class="text-base" />
        </NuxtLink>
        <UDashboardSidebarCollapse :class="collapsed ? 'mx-auto' : 'ms-auto'" />
      </template>

      <template #default="{ collapsed }">
        <UDashboardSearchButton :collapsed="collapsed" :label="t('palette.open')" />
        <UNavigationMenu :items="links" orientation="vertical" variant="pill" />
      </template>

      <template #footer="{ collapsed }">
        <footer class="flex w-full flex-col gap-3">
          <UNavigationMenu
            :items="accountItem"
            :collapsed="collapsed"
            orientation="vertical"
            variant="pill"
          />
          <UNavigationMenu
            :items="themeItem"
            :collapsed="collapsed"
            orientation="vertical"
            variant="pill"
          />
          <UNavigationMenu
            :items="localeItem"
            :collapsed="collapsed"
            orientation="vertical"
            variant="pill"
          />
          <div
            class="flex w-full items-center gap-2.5 border-t border-default pt-4"
            :class="collapsed ? 'justify-center' : 'justify-between'"
          >
            <div class="flex min-w-0 flex-1 items-center gap-2.5">
              <UAvatar
                :src="auth.profile?.avatarUrl ?? undefined"
                :alt="auth.profile?.fullName"
                size="sm"
                class="shrink-0"
              />
              <div v-if="!collapsed" class="flex min-w-0 flex-col text-left leading-none">
                <span class="truncate text-sm font-semibold">{{ auth.profile?.fullName }}</span>
                <!-- strip:changelog -->
                <ULink
                  to="/changelog"
                  class="mt-1 truncate text-[11px] text-muted hover:text-default"
                >
                  v{{ version }}
                </ULink>
                <!-- /strip:changelog -->
              </div>
            </div>
            <UTooltip v-if="!collapsed" :text="t('nav.logout')">
              <UButton
                variant="ghost"
                color="error"
                icon="i-lucide-log-out"
                :aria-label="t('nav.logout')"
                @click="logout"
              />
            </UTooltip>
          </div>
        </footer>
      </template>
    </UDashboardSidebar>

    <!-- the theme is one of our own actions, so its built-in one is off -->
    <UDashboardSearch :groups="commands" :color-mode="false" :title="t('palette.open')" />
    <ShortcutsHelp v-model:open="helpOpen" v-model:enabled="keysOn" :items="listedKeys" />

    <UDashboardPanel>
      <template #header>
        <UDashboardNavbar :title="pageTitle">
          <template #right>
            <!-- strip:notifications -->
            <NotificationBell v-if="notificationsEnabled" />
            <!-- /strip:notifications -->
            <!-- strip:feedback -->
            <FeedbackWidget />
            <!-- /strip:feedback -->
          </template>
        </UDashboardNavbar>
      </template>
      <template #body>
        <main>
          <slot />
        </main>
        <ConfirmModal />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
