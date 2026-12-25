// Everything in the app that talks to Supabase: the client module, the auth and notifications stores, the data
// composables, the row mappers and the server routes that use the database. A project on another database replaces this layer with one offering the same names.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = dirname(fileURLToPath(import.meta.url))
// Whatever Supabase this server talks to: hosted, local, or on another device in the network.
const hosts = [
  'https://*.supabase.co',
  'http://127.0.0.1:54321',
  ...(process.env.SUPABASE_URL ? [process.env.SUPABASE_URL] : []),
]

export default defineNuxtConfig({
  modules: ['@nuxtjs/supabase'],
  runtimeConfig: {
    // Shared secret the Supabase database webhook must send to the notification hook.
    notificationWebhookSecret: '',
  },
  supabase: {
    redirect: false,
    types: join(dir, '../../shared/types/database.types.ts'),
  },
  // added to the app's own content security policy
  security: {
    headers: {
      contentSecurityPolicy: {
        // the client's requests and its realtime socket
        'connect-src': [...hosts, ...hosts.map((h) => h.replace(/^http/, 'ws'))],
        // avatars
        'img-src': hosts,
      },
    },
  },
})
