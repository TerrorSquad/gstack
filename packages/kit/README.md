# gstack-kit

Scripts shared by web projects. Plain JavaScript, no dependencies, Node 24 or newer.

```json
"devDependencies": {
  "gstack-kit": "github:TerrorSquad/gstack#kit-v0.1.0&path:/packages/kit"
}
```

## kit-test

Runs the tests a change can affect, and never tests the same tree twice.

```
kit-test            what changed since the base branch (origin/main, else main)
kit-test --all      everything, passed before or not
kit-test --hook     for a pre-push hook: leaves out suites marked `hook: false`
kit-test --list     says what would run
kit-test --base X
```

It reads `kit.config.mjs` from the root of the repository:

```js
export default {
  // import prefixes of this project
  alias: { '~': 'app', '#shared': 'shared' },
  // a change here runs every suite whole
  everything: ['package.json', 'pnpm-lock.yaml', '*.config.*'],
  // these call for no tests
  ignore: ['**/*.md'],
  suites: [
    // with `tests`: only the test files whose imports reach a changed file
    { name: 'unit', run: ['node', '--test'], tests: ['app/**/*.test.ts'] },
    // without: the whole command, whenever something that is not ignored changed
    { name: 'types', run: ['pnpm', 'typecheck'] },
    // with `map`: the specs listed for the changed files; a changed file the map does not know runs them all
    {
      name: 'e2e',
      run: ['pnpm', 'exec', 'playwright', 'test'],
      tests: ['e2e/*.spec.ts'],
      map: [['app/pages/gallery/**', ['e2e/gallery.spec.ts']]],
      hook: false,
    },
  ],
}
```

`when: [globs]` on a suite runs it only if one of those files changed.

### What it can and cannot see

- A test that imports `node:fs` or `node:child_process`, itself or through what it imports, **always** runs when
  anything changed. So does one with a computed `import()` or an import that cannot be resolved.
- Auto-imports are not imports. A test that only works because a framework injects a name is not traced to the file
  that defines it.
- A passed tree is remembered in `.git`, per suite, with the base it was compared against. Ignored files (`.env`), tool versions and databases are not part of
  the tree: use `--all` when they change.
- `map` is a promise you make: a changed file that it lists runs only those specs.

`pnpm test` here runs the package's own tests.
