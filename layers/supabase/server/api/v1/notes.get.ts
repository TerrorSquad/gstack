// GET /api/v1/notes, the tenant's notes (an example endpoint: copy it for your own tables, always filtering by
// the tenant the key resolved to). Agents get the same over MCP: layers/admin/server/mcp.
export default defineEventHandler(async (event) => {
  const { db, tenant } = await requireApiKey(event)
  return tenantNotes(db, tenant)
})
