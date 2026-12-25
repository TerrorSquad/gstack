# gstack-kit

Scripts shared by web projects. TypeScript, no dependencies, no build step, Node 24 or newer. Node will not strip
types under `node_modules`, so each command in `bin/` loads `lib/ts.js`, which does it for this package's own files.

```json
"devDependencies": {
  "gstack-kit": "github:TerrorSquad/gstack#kit-v0.6.1&path:/packages/kit"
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

It reads `kit.config.ts` (or `.mjs`) from the root of the repository:

```js
import type { Config } from 'gstack-kit/config'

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
} satisfies Config
```

`when: [globs]` on a suite says which files it is about: it runs only if one of them changed, and other files are not
its concern.

### Recording what each browser spec runs

For a suite with `record: true`, every full run notes which `.vue` files each spec ran code from. Afterwards, a change
to one of those runs only those specs. It takes two things from the project:

```ts
// e2e/test.ts, which the specs import `test` from
import { test as base } from '@playwright/test'
import { recording } from 'gstack-kit/record'

export const test = base.extend(recording)
```

```ts
// nuxt.config.ts: client source maps, only while recording
sourcemap: { client: process.env.KIT_RECORD_DIR ? 'hidden' : false },
```

The recording lives in `.git`, so it is per machine and nothing is committed. It errs towards running more:

- only `.vue` files are narrowed. A `.ts` constant can be read without any function of its file running.
- a spec that failed, opens pages of its own (`newContext`, `newPage`), or is newer than the recording always runs.
- a component that another one started using since the recording brings that one's specs along.
- after 50 commits (`record: { maxAge }`) the recording is not trusted until the next full run.
- a component picked at run time (`<component :is>`) since the recording is not seen.

### What it can and cannot see

- A test that imports `node:fs` or `node:child_process`, itself or through what it imports, **always** runs when
  anything changed. So does one with a computed `import()` or an import that cannot be resolved.
- Auto-imports are not imports. A test that only works because a framework injects a name is not traced to the file
  that defines it.
- A passed tree is remembered in `.git`, per suite, with the base it was compared against. Ignored files (`.env`), tool versions and databases are not part of
  the tree: use `--all` when they change.
- `map` is a promise you make: a changed file that it lists runs only those specs.

## kit-check

Runs the checks turned on under `checks` in the config. `kit-check i18n pii` runs only those; `--fix` rewrites what
can be rewritten (`emDash`, `changelogDupes`).

| Check                         | Catches                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------- |
| `forbid`, `require`           | your own rules: a pattern that may not appear, or must                             |
| `envExample`, `ignoreFile`    | `.env.example` ignored; a deploy that would upload `.env`                          |
| `migrationOrder`              | a new migration dated before a committed one                                       |
| `apiKeysReveal`               | Supabase keys read without `--reveal` come back masked                             |
| `supabaseHoles`               | a user can change their own role; a sign-up or a policy trusts what users write    |
| `i18n`, `i18nKeys`            | locales out of step, duplicate keys, HTML in a message; a used key that is missing |
| `localeImports`, `intlLocale` | app code importing a locale file; an i18n code passed to `Intl`                    |
| `layerImports`                | `~` or `@` inside a Nuxt layer                                                     |
| `formFieldIds`                | a control in `<UFormField>` with no `id`                                           |
| `vueTemplates`                | a template that does not parse; a space between elements moved onto its own line   |
| `e2eProjects`                 | a spec no Playwright project runs                                                  |
| `pii`                         | words from an ignored file (`.pii`) found in tracked files                         |
| `emDash`                      | a spaced em dash in copy                                                           |
| `changelogDupes`              | an entry release-please logged twice through a merge commit                        |

In a `forge.toml` hook set `pass_files = false`: forge adds the staged file names, and `kit-check` takes arguments
as names of checks.

`true` takes a check's defaults; the options are in [lib/types.ts](lib/types.ts).

## kit-size

Download budgets, run after the build. Fails when a budget is passed, and when there is nothing to measure.

```ts
size: {
  dir: 'dist', // the build folder
  page: 'index.html', // read only for `initial`
  budgets: [
    // what the first page loads, together; `never` must not be in any of those files
    { name: 'first load', initial: true, total: 90, never: /SECRET/ },
    // each file on its own; a file is held to the first `each` rule that matches it
    { name: 'room', files: 'assets/room-*.js', each: 150 },
    { name: 'other chunks', files: 'assets/*.js', each: 40 },
    // all of them together, with an earlier warning
    { name: 'css', files: 'assets/*.css', warn: 30, total: 40 },
  ],
}
```

Sizes are KB, gzipped; `gzip: false` counts the bytes of the files.

## kit-bench

Starts the server, times it, and says what got slower than the last run on this machine.

```ts
// in kit.config.ts
bench: {
  prepare: ['pnpm', 'build'],
  start: ['node', '.output/server/index.mjs'], // leave out to measure one that is already running
  env: { PORT: '3010' },
  url: 'http://localhost:3010',
  requests: ['/api/health'], // each timed 10 times (`repeat`), median
  pages: ['/', '/login'], // loaded with the project's own Playwright
},
```

```sh
kit-bench               # measure and record in bench.json
kit-bench --no-record   # measure only
kit-bench --strict      # exit 1 when something got slower
```

Measured: start time, each request, and per page first and largest paint, blocking time, and how busy it is when idle.
For a Node server it started, also peak memory and event loop delay. A value counts as slower past 25 % (`slower`), and
only against runs from the same processor. Commit `bench.json` to keep the history.

## kit-look

Visits every screen of the app, light and dark, with the project's own Playwright.

```ts
// in kit.config.ts
screens: {
  url: 'http://localhost:3000', // a server you have running
  list: [
    '/', // a path, or a name and the steps that get there
    { name: 'editor', open: async (page) => { await page.goto('/app'); await page.getByRole('button', { name: 'New' }).click() } },
  ],
  before: (page) => page.route('**/api/**', (r) => r.fulfill({ status: 401, json: {} })),
},
```

```sh
kit-look                  # .kit-look/: one picture per screen and theme, and sheet.png with all of them
kit-look editor           # only that screen
kit-look --contrast       # text at 4.5:1 (3:1 large) and field edges at 3:1; exits 1 when something is too faint
```

Each screen starts in a fresh browser context. Also: `themes`, `viewport`, `scale`, `locale`, `settle` (ms to wait once
open), `launch` (Chromium arguments), `ignore` (a selector `--contrast` skips), `out`. An app that keeps its theme in
its own setting rather than following the system sets it in `before`, which gets the theme.

## kit-sql

One SQL file against `DATABASE_URL`, in a transaction that rolls back on error. Needs the project's own `pg`.

```sh
kit-sql change.sql                        # local: runs at once
kit-sql --env-file .env.prod change.sql   # remote: type the host back, at a terminal
```

A host that is not this machine is never touched without that. The connection checks the server's certificate unless the
address says otherwise with `sslmode`. Scripts of your own can ask the same way:

```ts
import { confirmHost, hostOf } from 'gstack-kit/confirm'

if (!(await confirmHost(hostOf(process.env.DATABASE_URL!), ['deletes the demo rows'])))
  process.exit(1)
```

## kit-keep-assets

Between build and deploy: copies the live site's hashed files into the new build, so tabs opened before the deploy keep
working. Files the new build already has are left alone.

```sh
kit-keep-assets https://example.com --into .output/public/_nuxt
```

It follows what the live page, its scripts and its styles name. `--path` when the folder is served under another path
than its own name.

## kit-flatten-json

`kit-flatten-json <files>` rewrites locale files as flat, sorted JSON. For a pre-commit hook.

`pnpm test` here type-checks and runs the package's own tests.

## kit-serve

Starts a server in the background, waits until it answers, and stops it with everything it started.

```ts
serve: {
  e2e: { run: 'pnpm dev --port 3010', url: 'http://localhost:3010/login', env: { PORT: '3010' }, clear: ['node_modules/.vite'] },
},
```

```sh
kit-serve start e2e                     # (re)start, and leave it running
kit-serve stop e2e
kit-serve e2e -- playwright test        # start, run, stop
```

It refuses when something else already answers at the address: that could be an old build.

## kit-verify

Everything that must be green before a merge. It stops at the first step that fails.

```ts
verify: [
  'pnpm typecheck',
  ['pnpm test', 'pnpm lint'],                                          // side by side
  { serve: 'e2e', run: [['playwright test --project=app', 'playwright test --project=a11y']] },
],
```

## kit-static

`kit-static dist --base /game/ --port 3120` serves a built folder from a subfolder, to test a build the way some hosts
serve it.

## Temporary folders in tests

```ts
import { tempDir } from 'gstack-kit/tmp'

const dir = tempDir('my-test-') // removed when the test process ends
```

## Monkey walk and soak

Two Playwright helpers. `monkey` clicks and types at random through the app as it is on screen, and fails at the first
error the page throws, console error or 5xx answer. The same seed against the same app walks the same way again.

```ts
import { monkey, soak } from 'gstack-kit/monkey'

await monkey(page, { seed: 1, steps: 200, skip: '[data-testid=sign-out]', allow: /expected noise/ })
await soak(page, { rounds: 8, steps: 50 }) // Chromium: fails when heap, DOM nodes or listeners keep growing
```

It stays on the app's own address and never follows downloads or new-tab links. Mark what it must not touch with
`data-monkey="skip"`.

## kit-linux

Runs a command inside Playwright's Linux image of the installed version, so screenshots and browser tests come out the
same on a Mac as in CI.

```sh
kit-linux -- pnpm exec playwright test --project=visual --update-snapshots
```

Needs Docker. The repository is mounted as it is; `node_modules`, `.nuxt` and `.data` are volumes of the checkout's
own. `linux/amd64` by default, as hosted CI is (`--platform linux/arm64` is faster on an Apple chip). A dev server or a
database on your machine is at `host.docker.internal`, not `localhost`, from in there.

## kit-ship

From a finished branch to the live site, stopping at the first thing that fails: the checks, pull request, merge,
version tag, deploy, and a look at what is live.

```ts
ship: {
  deploy: 'pnpm cf:deploy',
  live: 'https://example.com/api/health', // its answer must contain the new version
  into: ['development', 'main'],          // default ['main']
  // check: 'pnpm test',                  // default: the `verify` steps
  // ci: true,                            // wait for the pull request's CI checks
  // skipCi: true,                        // [skip ci] in what kit-ship commits and merges
  // release: true,                       // a GitHub release for the tag
},
```

```sh
kit-ship "Title of the change" --dry-run   # which version, which way
kit-ship "Title of the change"
```

The version is the one in `package.json` if it has no tag yet; otherwise it is bumped from the commit messages (`feat`
raises the minor number, a breaking change the major one, before 1.0 the minor one; anything else the patch). Needs
`gh`, a clean tree, and a branch that has the latest of the one it goes into.

## kit-assets

The pictures a web project needs, from two files of its own.

| From                 | To                                                                         |
| -------------------- | -------------------------------------------------------------------------- |
| `public/favicon.svg` | `favicon.ico` (16, 32, 48), `apple-touch-icon.png`, `icon-192.png`, `-512` |
| `og-card.html`       | `og.png`, 1200x630: the image shown where a link is shared                 |

```sh
kit-assets
```

The card is an ordinary page; it can point at the project's own fonts and pictures by relative path. Other paths:
`assets: { icon, card, out, background }` in `kit.config`. Uses the project's Playwright. Commit what it makes.

## kit-film

Films named scenes of the running app, with a visible pointer and captions, and cuts them into one `film.mp4`: a
trailer, a store's cover and preview, a short post.

```ts
film: {
  url: 'http://localhost:3000',
  // size: { width: 1920, height: 1080 }, sound: true, theme: 'dark', locale: 'sr-RS', before: signIn,
  scenes: [
    { name: 'home', open: '/', seconds: 4, caption: 'Plan a room', still: true },
    { name: 'draw', open: '/app', hide: '.toast', act: async (page) => page.getByRole('button', { name: 'Draw' }).click() },
  ],
},
```

```sh
kit-serve e2e -- kit-film     # every scene, then the cut
kit-film draw                 # film one again, keep the others, cut again
kit-film --cut
```

`still` also saves the scene's last moment as a picture (a cover). With `sound`, what the page plays through Web Audio is
recorded, and each scene's loudness printed. The cut needs ffmpeg; without it the scenes stay as `.webm`. The output
folder, `.kit-film/`, ignores itself. Screenshots of every screen are `kit-look`; icons and the social image
`kit-assets`.

## kit-pdf

`kit-pdf <url or file> <out.pdf> --pages 2` prints a page as the browser would (backgrounds on, the page's own `@page`
rule), and fails when it runs over the pages: a résumé, an offer. With a server: `kit-serve dev -- kit-pdf
http://localhost:3000/resume public/resume.pdf`.

## kit-claude-hook

Two Claude Code mistakes refused before they happen: `npm` or `npx` in a `pnpm` project, and resetting or reseeding the
database while a Playwright run is using it. In `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node --disable-warning=ExperimentalWarning \"$CLAUDE_PROJECT_DIR/node_modules/gstack-kit/bin/kit-claude-hook.js\""
          }
        ]
      }
    ]
  }
}
```

## kit-db-types and kit-db-backup

`kit-db-types` writes the typed database client from the local Supabase (`dbTypes` in `kit.config` for another path).
It refuses a schema that keeps under half of the tables the file has now: that is another project's database on the same
port. As a pre-commit hook on migrations, `kit-db-types --hook` stages the file and only warns when it cannot.

`kit-db-backup <table...>` saves the rows of chosen tables to `backups/` before something wipes them, when getting them
again is slow or costs money (embeddings, imports); `kit-db-backup --restore <file>` puts them back in one
transaction. It uses this project's own Supabase container, or `DATABASE_URL`.

## kit-scrub and kit-export

`kit-scrub` looks through everything a repository has ever held before it goes public: secrets (with
[gitleaks](https://github.com/gitleaks/gitleaks)), emails, home paths, machine names and the words in `.pii`, in every
version of every file and every commit message. It prints kinds and places; the values are in `.kit-scrub/report.tsv`.
`kit-scrub --staged` looks for secrets in what is about to be committed. `scrub: { allow: [/support@acme/] }` in
`kit.config` for what is fine to publish.

`kit-export <empty folder>` makes a clean public copy of a private repository from HEAD: without the env files and what
`export: { exclude: ['notes/**'] }` names, and without what Markdown keeps between `<!-- private -->` and
`<!-- /private -->`. The copy is looked through the same way, and anything found fails it.

## Git LFS

forge owns the pre-push hook, so git-lfs's own never runs and large files stay behind. In `forge.toml`:

```toml
[hooks.pre-push.tools.lfs]
command = "git"
args = ["lfs", "push", "origin", "HEAD"]
type = "system"
```
