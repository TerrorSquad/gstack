import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { expect, test } from '@playwright/test'

// the official client, as an agent would connect
const mcp = async (base: string, key: string) => {
  const client = new Client({ name: 'e2e', version: '1' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', base), {
      requestInit: { headers: { Authorization: `Bearer ${key}` } },
    }),
  )
  return client
}

// An admin creates an API key; the read-only API answers with that tenant's data, and stops after revoking.
test('API key: create, use, revoke', async ({ page, request, baseURL }) => {
  const name = `E2E integration ${Date.now()}` // the demo tenant keeps keys from earlier runs
  await page.goto('/admin')
  await page.waitForLoadState('networkidle')
  await page.getByTestId('api-key-name').fill(name)
  await page.getByTestId('api-key-create').click()
  const key = (await page.getByTestId('api-key-value').innerText()).trim()
  expect(key).toMatch(/^sk_/)

  const notes = await request.get('/api/v1/notes', { headers: { Authorization: `Bearer ${key}` } })
  expect(notes.status()).toBe(200)
  expect((await notes.json()).length).toBeGreaterThan(0)
  expect((await request.get('/api/v1/notes')).status()).toBe(401)

  const agent = await mcp(baseURL!, key)
  const { tools } = await agent.listTools()
  expect(tools.map((tool) => tool.name)).toEqual(['list_notes'])
  const answer = await agent.callTool({ name: 'list_notes' })
  const [content] = answer.content as { text: string }[]
  expect(JSON.parse(content!.text)).toEqual(await notes.json())
  await expect(mcp(baseURL!, `sk_${'0'.repeat(48)}`)).rejects.toThrow()

  await page
    .getByTestId('api-keys')
    .locator('li')
    .filter({ hasText: name })
    .getByRole('button', { name: /Revoke|Opozovi/ })
    .click()
  await expect(page.getByTestId('api-keys').locator('li').filter({ hasText: name })).toContainText(
    /Revoked|Opozvan/,
  )
  expect(
    (await request.get('/api/v1/notes', { headers: { Authorization: `Bearer ${key}` } })).status(),
  ).toBe(401)
  // a session opened before the revoke ends with it: the key is asked for every time
  await expect(agent.listTools()).rejects.toThrow()
})
