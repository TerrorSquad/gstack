// The one plain JavaScript file, besides the commands that import it. Node will not strip the types of a file under
// node_modules, which is where this package is installed, so this does it, for this package's own files only.
import { readFileSync } from 'node:fs'
import { registerHooks, stripTypeScriptTypes } from 'node:module'

const here = new URL('.', import.meta.url).href

registerHooks({
  load(url, context, next) {
    if (!url.startsWith(here) || !url.endsWith('.ts')) return next(url, context)
    const source = stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'))
    return { format: 'module', source, shortCircuit: true }
  },
})
