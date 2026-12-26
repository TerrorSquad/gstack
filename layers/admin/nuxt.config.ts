export default defineNuxtConfig({
  // MCP at /mcp, read from server/mcp. Agents come with an API key, not a browser session, so no CSRF token.
  modules: ['@nuxtjs/mcp-toolkit'],
  routeRules: { '/mcp': { csurf: false } },
  // lets a tool read the request it answers (useEvent)
  nitro: { experimental: { asyncContext: true } },
})
