// Serves a built folder, optionally from a subfolder, the way some hosts do:
//   kit-static <folder> [--base /game/] [--port 3120]
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { base: { type: 'string' }, port: { type: 'string' } },
})
if (!positionals[0]) {
  console.error('usage: kit-static <folder> [--base /game/] [--port 3120]')
  process.exit(2)
}
const root = resolve(positionals[0])
const base = `/${(values.base ?? '/').replace(/^\/|\/$/g, '')}/`.replace('//', '/')
const port = Number(values.port ?? 3120)

createServer(async (req, res) => {
  let path: string
  try {
    // not through `new URL`, which would tidy `..` away before it can be refused
    path = decodeURIComponent(req.url!.split('?')[0]!)
  } catch {
    return void res.writeHead(400).end()
  }
  if (!path.startsWith(base)) return void res.writeHead(404).end()
  let file = join(root, path.slice(base.length))
  if (file !== root && file !== root + sep && !file.startsWith(root + sep))
    return void res.writeHead(403).end()
  try {
    if ((await stat(file)).isDirectory()) {
      // without the slash, the page's relative links would point one folder up
      if (!path.endsWith('/')) return void res.writeHead(301, { location: `${path}/` }).end()
      file = join(file, 'index.html')
    }
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, () => console.log(`kit-static: ${root} at http://localhost:${port}${base}`))
