// MCP, for agents: what the read-only REST API gives, behind the same keys. Connect with
// `claude mcp add --transport http app https://<site>/mcp --header "Authorization: Bearer sk_…"`.
export default defineMcpHandler({
  // asked on every request, so a revoked key stops at once
  middleware: async (event) => {
    event.context.apiKey = await requireApiKey(event)
  },
})
