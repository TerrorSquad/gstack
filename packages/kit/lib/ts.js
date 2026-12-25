// The one plain JavaScript file, besides the commands that import it. Node will not strip the types of a file under
// node_modules, which is where this package is installed, so this does it, for this package's own files only.
import { readFileSync } from 'node:fs'
import { registerHooks, stripTypeScriptTypes } from 'node:module'

const here = new URL('.', import.meta.url).href

registerHooks({
  load(url, context, next) {
    if (!url.startsWith(here) || !url.endsWith('.ts')) return next(url, context)
    // Node calls stripping experimental on every use; a project that imports a helper should not have to hear it
    const { emitWarning } = process
    process.emitWarning = () => {}
    const source = stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'))
    process.emitWarning = emitWarning
    return { format: 'module', source, shortCircuit: true }
  },
})
