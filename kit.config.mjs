// What `kit-test` runs, and for which changes. See packages/kit/README.md.
export default {
  alias: { '~': 'app', '@': 'app', '#shared': 'shared' },
  everything: ['package.json', 'pnpm-lock.yaml', '*.config.*', 'tsconfig.json', 'i18n/**'],
  ignore: ['**/*.md', 'docs/**', 'site/**', '.claude/**', 'LICENSE'],
  suites: [
    {
      name: 'unit',
      run: ['pnpm', 'exec', 'vitest', 'run'],
      tests: ['{app,server,shared,layers,scripts}/**/*.test.ts', 'e2e/*.test.ts'],
    },
    { name: 'types', run: ['pnpm', 'typecheck'] },
    { name: 'kit', run: ['pnpm', '--filter', 'gstack-kit', 'test'], when: ['packages/kit/**'] },
    // Needs the local database up and seeded, so not in the pre-push hook.
    {
      name: 'e2e',
      run: ['pnpm', 'exec', 'playwright', 'test', '--pass-with-no-tests'],
      tests: ['e2e/**/*.spec.ts'],
      // No source path is mapped yet: a changed spec runs itself, any other source file runs them all.
      map: [],
      hook: false,
    },
  ],
}
