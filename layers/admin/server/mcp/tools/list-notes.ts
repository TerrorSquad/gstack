// One file per tool. Every query filters by the tenant the key resolved to; nothing in the arguments may choose it.
export default defineMcpTool({
  name: 'list_notes',
  description: "The team's notes, newest first.",
  annotations: { readOnlyHint: true },
  handler: async () => {
    const { db, tenant } = useEvent().context.apiKey as Awaited<ReturnType<typeof requireApiKey>>
    return { content: [{ type: 'text', text: JSON.stringify(await tenantNotes(db, tenant)) }] }
  },
})
