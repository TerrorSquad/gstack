import { defineConfig } from 'cf/config'

// The generated pages (`pnpm generate`), served by Cloudflare: no code runs there. `pnpm deploy:prod` uploads them.
// Sign in once with `pnpm exec cf auth login`.
export default defineConfig({
  worker: {
    name: 'gstack',
    compatibilityDate: '2026-12-01',
    // /contact is served as it is linked, without a redirect to /contact/
    assets: { htmlHandling: 'drop-trailing-slash', notFoundHandling: '404-page' },
  },
})
