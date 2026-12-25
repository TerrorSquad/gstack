// The shape of kit.config.ts:
//   import type { Config } from 'gstack-kit/config'
//   export default { ... } satisfies Config
type Globs = string | string[]

export interface Suite {
  name: string
  /** The command and its arguments; picked test files are added at the end. */
  run: string[]
  /** Which files are this suite's tests. Without it the command runs as it is. */
  tests?: string[]
  /** `[changed files, tests to run]`. Without it, tests are picked by following their imports. */
  map?: [source: string, tests: string[]][]
  /**
   * A browser suite that records, on each full run, which components each spec ran. A change to a recorded component
   * then runs only those specs. Needs `gstack-kit/record` in the project's fixtures. `maxAge`: commits a recording is
   * trusted for (50).
   */
  record?: true | { maxAge?: number }
  /** The files this suite is about: it runs only if one of them changed, and others do not concern it. */
  when?: string[]
  /** `false` leaves the suite out of `kit-test --hook`. */
  hook?: boolean
}

export interface Forbid {
  files: Globs
  except?: Globs
  /** Without a pattern, a matching file may not exist. */
  pattern?: RegExp
  why: string
}

export interface Require {
  file: string
  pattern: RegExp
  why: string
}

interface Files {
  files?: Globs
  except?: Globs
}

/** `true` takes the defaults. */
export interface Checks {
  forbid?: Forbid[]
  require?: Require[]
  envExample?: true
  ignoreFile?: true | { file?: string; lines?: string[] }
  migrationOrder?: true | { dir?: string }
  apiKeysReveal?: true | Files
  /** Known security holes in Supabase migrations. `allow`: tables whose rows may be updated whole. */
  supabaseHoles?: true | { dir?: string; allow?: string | string[] }
  i18n?: true | { dir?: string; reference?: string }
  i18nKeys?: true | { sources?: string; locales?: string }
  localeImports?: true | Files
  intlLocale?: true | Files
  layerImports?: true | Files
  formFieldIds?: true | (Files & { controls?: string[] })
  vueTemplates?: true | Files
  e2eProjects?: true | (Files & { configs?: string[] })
  pii?: true | { words?: string; allow?: string[] }
  emDash?: true | Files
  changelogDupes?: true | { file?: string }
}

export interface Budget {
  /** Shown in the output. */
  name: string
  /** Globs from the build folder. */
  files?: Globs
  /** Instead of `files`: the scripts and styles the first page loads. */
  initial?: true
  /** KB for all of them together, or for each one. */
  total?: number
  each?: number
  /** KB past which it says so and still passes. */
  warn?: number
  /** Measured as downloaded, gzipped. `false` counts the bytes of the file. */
  gzip?: boolean
  /** Must not be in any of these files. */
  never?: RegExp
}

export interface Bench {
  /** Where the server answers, e.g. `http://localhost:3000`. */
  url: string
  /** Starts the server. Without it, one must already be running. */
  start?: string[]
  /** Added to the server's environment. */
  env?: Record<string, string>
  /** Run first: makes the data to time against. */
  prepare?: string[]
  /** A path that answers when the server is ready. Default: /. */
  health?: string
  /** Paths to time, `repeat` times each (10). */
  requests?: string[]
  /** Paths to open in a browser; needs the project's @playwright/test. */
  pages?: string[]
  repeat?: number
  /** How long after `load` a page is left to settle, in ms (2000). */
  settle?: number
  /** Where the history is kept. Default: bench.json. */
  results?: string
  /** How much worse counts as slower, in percent (25). */
  slower?: number
}

// Projects without Playwright installed still use the rest of the kit.
// @ts-ignore
type Page = import('@playwright/test').Page

export interface Screen {
  name: string
  /** A path under `url`, or the steps that get there. */
  open: string | ((page: Page) => Promise<unknown>)
}

export interface Screens {
  url?: string
  /** A plain string is a path, and its own name. */
  list: (string | Screen)[]
  /** Runs before each screen is opened: fake routes, stored settings. */
  before?: (page: Page, theme: 'light' | 'dark') => Promise<unknown>
  themes?: ('light' | 'dark')[]
  viewport?: { width: number; height: number }
  /** Device pixels per CSS pixel. */
  scale?: number
  locale?: string
  /** Ms to wait once a screen is open. */
  settle?: number
  /** Extra Chromium arguments, such as the ones that turn the GPU on. */
  launch?: string[]
  /** A selector for what `--contrast` leaves out. */
  ignore?: string
  out?: string
}

export interface Server {
  /** The command that serves, run by the shell at the root of the repository. */
  run: string
  /** Up when this answers. */
  url: string
  env?: Record<string, string>
  /** Folders removed before it starts, e.g. a bundler's cache. */
  clear?: string[]
  /** Seconds to wait for the first answer. Default 180. */
  wait?: number
}

/** A command; commands to run side by side; or steps that need a server from `serve`. */
export type VerifyStep = string | string[] | { serve: string; run: VerifyStep[] }

export interface Ship {
  /** The command that deploys what is checked out. */
  deploy: string
  /** An address whose answer contains the version once the deploy is live, e.g. a health endpoint. */
  live: string
  /** Branches a change goes through, in order; the last is the released one. Default ['main']. */
  into?: string[]
  /** Checks before anything is pushed. Default: the `verify` steps. */
  check?: string
  /** Wait for the pull request's CI checks before merging. */
  ci?: boolean
  /** Put [skip ci] in the commits and merges kit-ship makes, where CI must not run. */
  skipCi?: boolean
  /** Also create a GitHub release for the tag. */
  release?: boolean
  /** Seconds to wait for the live site to show the version. Default 120. */
  wait?: number
}

export interface Assets {
  /** Default 'public/favicon.svg'. */
  icon?: string
  /** A 1200x630 page photographed as the social image. Default 'og-card.html'; none, no image. */
  card?: string
  /** Where the pictures go. Default 'public'. */
  out?: string
  /** Behind the Apple touch icon, which cannot be see-through. Default white. */
  background?: string
}

export interface Scene {
  name: string
  /** A path under `url`, or steps that get the page where the scene begins. */
  open: string | ((page: Page) => Promise<unknown>)
  /** How long it is on screen. Default 5. */
  seconds?: number
  caption?: string
  /** What happens on camera. */
  act?: (page: Page) => Promise<unknown>
  /** What the camera does not need: a CSS selector. */
  hide?: string
  /** Also save the last moment as a picture, e.g. a cover. */
  still?: boolean
}

export interface Film {
  /** Where the running app is. */
  url: string
  scenes: Scene[]
  /** Default 1920x1080. */
  size?: { width: number; height: number }
  /** Record what the page plays through Web Audio. */
  sound?: boolean
  /** Runs before each scene is opened: sign in, fake routes, stored settings. */
  before?: (page: Page) => Promise<unknown>
  theme?: 'light' | 'dark'
  locale?: string
  /** Extra Chromium arguments, such as the ones that turn the GPU on. */
  launch?: string[]
  /** Default '.kit-film'. */
  out?: string
}

export interface Config {
  /** Servers `kit-serve` and `kit-verify` can start, by name. */
  serve?: Record<string, Server>
  /** Everything that must be green before a merge, in order. */
  verify?: VerifyStep[]
  /** For `kit-scrub` and `kit-export`: values that are fine to publish, e.g. a support address. */
  scrub?: { allow?: RegExp[] }
  /** What `kit-export` leaves out of the public copy, as globs. */
  export?: { exclude?: string[] }
  /** Where `kit-db-types` writes. Default 'shared/types/database.types.ts'. */
  dbTypes?: string
  /** What `kit-film` films. */
  film?: Film
  /** What `kit-assets` draws from and where to. */
  assets?: Assets
  /** How `kit-ship` takes a branch to live. */
  ship?: Ship
  /** What to compare with. Default: origin/main, else main. */
  base?: string
  /** Import prefixes of the project, e.g. `{ '~': 'app' }`. */
  alias?: Record<string, string>
  /** A change here runs every suite whole. */
  everything?: string[]
  /** These call for no tests. */
  ignore?: string[]
  suites?: Suite[]
  checks?: Checks
  bench?: Bench
  screens?: Screens
  size?: {
    /** The build folder. Default: dist. */
    dir?: string
    /** The first page, in that folder. Default: index.html. */
    page?: string
    budgets: Budget[]
  }
}
