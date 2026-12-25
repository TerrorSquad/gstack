// Plain JavaScript for the same reason as bin/: under node_modules the types have to be stripped first.
import './lib/ts.js'

export const { confirmHost, hostOf, isLocal } = await import('./lib/confirm.ts')
