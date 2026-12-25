// Run between build and deploy: brings the live version's hashed files into the new build, so that a tab opened before
// the deploy can still load what it has not asked for yet.
//   kit-keep-assets <live url> --into .output/public/_nuxt [--path /_nuxt/]
import { existsSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'

const { values: opt, positionals } = parseArgs({
  options: { into: { type: 'string' }, path: { type: 'string' } },
  allowPositionals: true,
})
const stop = (text: string, code: number): never => {
  console.error(`kit-keep-assets: ${text}`)
  process.exit(code)
}
const [site] = positionals
const into = opt.into
if (!site || !into) stop('usage: kit-keep-assets <live url> --into <the build’s assets folder>', 2)
if (!existsSync(into!)) stop(`no folder ${into}: build first`, 2)
/** Where the site serves that folder. */
const path = opt.path ?? `/${basename(into!)}/`

// A content hash at the end of the name, on its own or after a dash.
const NAME =
  /[\w.-]*[\w-]{8}\.(?:js|css|json|wasm|webp|avif|png|jpg|svg|woff2|glb|mp3|ogg|wav|bin)\b/g
const named = (text: string) => [...new Set(text.match(NAME))]

/** One dropped connection should not stop a deploy. */
async function get(url: string | URL, tries = 3): Promise<Response> {
  try {
    return await fetch(url)
  } catch (error) {
    if (tries === 1) throw error
    await new Promise((resolve) => setTimeout(resolve, 200))
    return get(url, tries - 1)
  }
}

const page = await get(site!)
if (!page.ok) stop(`${site} answered ${page.status}`, 1)
const queue = named(await page.text())
let kept = 0
// A few at a time: a few hundred requests at once get connections dropped.
let at = 0
while (at < queue.length) {
  const batch = queue.slice(at, at + 8)
  at += batch.length
  const found = await Promise.all(
    batch.map(async (name) => {
      const response = await get(new URL(path + name, site))
      // A name in a script need not be a file: the host then answers 404, or with the app's page.
      if (!response.ok || response.headers.get('content-type')?.startsWith('text/html')) return []
      const body = new Uint8Array(await response.arrayBuffer())
      // Names cannot hold a slash, so this stays inside the folder.
      const file = join(into!, name)
      if (!existsSync(file)) {
        writeFileSync(file, body)
        kept++
      }
      return /\.(js|css)$/.test(name) ? named(new TextDecoder().decode(body)) : []
    }),
  )
  for (const name of found.flat()) if (!queue.includes(name)) queue.push(name)
}
console.log(`kept ${kept} files of the live version`)
