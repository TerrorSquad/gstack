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
  /** Run only if one of these changed. */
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

export interface Config {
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
}
