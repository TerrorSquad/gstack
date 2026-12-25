// Each check: a project it must pass and the mistake it must catch.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

import { repo, write, type Repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-check.js')
const config = (checks: string) => ({ 'kit.config.mjs': `export default { checks: ${checks} }\n` })

function check(r: Repo, ...args: string[]) {
  const out = spawnSync('node', [BIN, ...args], { cwd: r.dir, encoding: 'utf8' })
  return { code: out.status, out: out.stdout + out.stderr }
}

/** `files` pass; after `breaking` is written the check fails and names each of `says`. */
function catches(
  checks: string,
  files: Record<string, string>,
  breaking: Record<string, string>,
  says: RegExp[],
) {
  const r = repo({ ...config(checks), ...files })
  const before = check(r)
  assert.equal(before.code, 0, before.out)
  for (const [path, text] of Object.entries(breaking)) r.write(path, text)
  const after = check(r)
  assert.equal(after.code, 1, after.out)
  for (const s of says) assert.match(after.out, s)
  return r
}

test('forbid: a pattern in matching files, with exceptions', () => {
  const r = catches(
    `{ forbid: [{ files: 'app/**/*.ts', except: 'app/ok.ts', pattern: /GStack/, why: 'starter name' }] }`,
    { 'app/a.ts': 'const a = 1\n', 'app/ok.ts': 'GStack\n', 'docs/x.md': 'GStack\n' },
    { 'app/a.ts': 'const a = 1\n// GStack\n' },
    [/app\/a\.ts:2: starter name/],
  )
  assert.doesNotMatch(check(r).out, /ok\.ts|x\.md/)
})

test('forbid without a pattern: a file that should not exist', () => {
  catches(
    `{ forbid: [{ files: '**/*.mjs', except: 'kit.config.mjs', why: 'write .ts' }] }`,
    {},
    { 'a.mjs': '1\n' },
    [/a\.mjs: write \.ts/],
  )
})

test('require: a file must hold a pattern', () => {
  catches(
    `{ require: [{ file: 'nuxt.config.ts', pattern: /regions: \\['fra1'\\]/, why: 'pin the region' }] }`,
    { 'nuxt.config.ts': "regions: ['fra1']\n" },
    { 'nuxt.config.ts': 'export default {}\n' },
    [/nuxt\.config\.ts: pin the region/],
  )
})

test('envExample: .env.example must not be ignored', () => {
  catches(
    '{ envExample: true }',
    { '.gitignore': '.env\n', '.env.example': '' },
    { '.gitignore': '.env*\n' },
    [/\.env\.example/],
  )
})

test('ignoreFile: a deploy ignore file must list what may not be uploaded', () => {
  catches(
    "{ ignoreFile: { file: '.vercelignore', lines: ['.env*'] } }",
    { '.vercelignore': '.env*\n' },
    { '.vercelignore': 'dist\n' },
    [/\.vercelignore must list \.env\*/],
  )
})

test('migrationOrder: a new migration sorts after the committed ones', () => {
  const r = repo({ ...config('{ migrationOrder: true }'), 'supabase/migrations/202602_b.sql': '' })
  r.write('supabase/migrations/202603_c.sql', '')
  r.git('add', '-A')
  assert.equal(check(r).code, 0)
  r.write('supabase/migrations/202601_a.sql', '')
  r.git('add', '-A')
  const out = check(r)
  assert.equal(out.code, 1)
  assert.match(out.out, /202601_a\.sql: dated before .*202602_b/)
})

test('apiKeysReveal: Supabase secret keys come back masked without --reveal', () => {
  catches(
    '{ apiKeysReveal: true }',
    { 'scripts/k.ts': "run(['projects', 'api-keys', '--reveal'])\n" },
    { 'scripts/k.ts': "run(['projects', 'api-keys'])\n" },
    [/scripts\/k\.ts: .*--reveal/],
  )
})

test('i18n: parity with the reference locale, duplicates, broken JSON, HTML in a message', () => {
  catches(
    "{ i18n: { reference: 'en' } }",
    {
      'i18n/locales/en.json': '{\n  "a": "1",\n  "b": "2"\n}\n',
      'i18n/locales/sr.json': '{\n  "a": "1",\n  "b": "2"\n}\n',
    },
    { 'i18n/locales/sr.json': '{\n  "a": "1",\n  "a": "2",\n  "c": "<module>.view"\n}\n' },
    [/duplicate key.*a/, /missing.*b/, /not in en\.json.*c/, /looks like HTML/],
  )
})

test('i18n: broken JSON is reported, not thrown', () => {
  catches(
    "{ i18n: { reference: 'en' } }",
    { 'i18n/locales/en.json': '{}\n' },
    { 'i18n/locales/en.json': '{' },
    [/en\.json: invalid JSON/],
  )
})

test('localeImports: app code must not import a locale file; server code may', () => {
  catches(
    '{ localeImports: true }',
    { 'server/a.ts': "import en from '../i18n/locales/en.json'\n" },
    { 'app/a.ts': "import en from '~~/i18n/locales/en.json'\n" },
    [/app\/a\.ts/],
  )
})

test('intlLocale: the i18n code must not reach Intl', () => {
  catches(
    '{ intlLocale: true }',
    { 'app/a.ts': 'new Intl.NumberFormat(intlLocale(locale.value))\n' },
    { 'app/b.ts': 'new Intl.NumberFormat(locale.value)\n' },
    [/app\/b\.ts:1/],
  )
})

test('layerImports: `~` in a layer reaches into the root', () => {
  catches(
    '{ layerImports: true }',
    {
      'layers/a/x.ts': "// from '~/y'\nimport z from '#shared/z'\n",
      'app/y.ts': "import y from '~/y'\n",
    },
    { 'layers/a/x.ts': "const y = await import('@/y')\n" },
    [/layers\/a\/x\.ts:1/],
  )
})

test('formFieldIds: a control in a form field needs an id', () => {
  catches(
    '{ formFieldIds: true }',
    { 'app/a.vue': '<template><UFormField><UInput id="a" /></UFormField><UInput /></template>\n' },
    { 'app/a.vue': '<template>\n<UFormField><UInput v-model="x" /></UFormField>\n</template>\n' },
    [/app\/a\.vue:2/],
  )
})

test('e2eProjects: a spec that no project collects', () => {
  catches(
    "{ e2eProjects: { configs: ['playwright.config.ts'] } }",
    { 'playwright.config.ts': 'testMatch: /smoke\\.spec\\.ts/,\n', 'e2e/smoke.spec.ts': '' },
    { 'e2e/deep/new.spec.ts': '' },
    [/e2e\/deep\/new\.spec\.ts/],
  )
})

test('e2eProjects: a config it cannot read is a failure, not a pass', () => {
  const r = repo({
    ...config('{ e2eProjects: true }'),
    'playwright.config.ts': '',
    'e2e/a.spec.ts': '',
  })
  assert.match(check(r).out, /no `testMatch/)
})

test('pii: words from a file that is never committed', () => {
  const r = catches(
    "{ pii: { words: '.pii', allow: ['LICENSE'] } }",
    { '.gitignore': '.pii\n', LICENSE: 'Jane Roe\n', 'a.ts': 'ok\n' },
    { '.pii': 'jane\\s+roe\n', 'a.ts': '// by Jane Roe\n' },
    [/a\.ts:1/],
  )
  r.write('.gitignore', '')
  assert.match(check(r).out, /\.pii .*ignored/)
})

test('pii: with no word list there is nothing to check, and it says so', () => {
  const out = check(repo({ ...config("{ pii: { words: '.pii' } }"), 'a.ts': 'x\n' }))
  assert.equal(out.code, 0)
  assert.match(out.out, /no \.pii/)
})

test('emDash: the spaced pause is caught, and --fix rewrites it; a lone dash stays', () => {
  const r = catches(
    "{ emDash: { files: 'app/**' } }",
    { 'app/a.ts': "const empty = '—'\n" },
    { 'app/b.ts': "const s = 'one — two'\n" },
    [/app\/b\.ts/],
  )
  assert.equal(check(r, '--fix').code, 0)
  assert.equal(readFileSync(join(r.dir, 'app/b.ts'), 'utf8'), "const s = 'one - two'\n")
})

test('changelogDupes: the entry a merge commit repeats', () => {
  const r = repo({ ...config('{ changelogDupes: true }'), 'CHANGELOG.md': '# c\n' })
  r.git('switch', '-qc', 'f')
  r.write('a', '1')
  r.git('add', '-A')
  r.git('commit', '-qm', 'feat: a')
  const own = r.git('rev-parse', 'HEAD').trim()
  r.git('switch', '-q', 'main')
  r.git('merge', '-q', '--no-ff', '-m', 'merge', 'f')
  const merge = r.git('rev-parse', 'HEAD').trim()
  const entry = (sha: string) => `* add a ([${sha.slice(0, 7)}](https://x/commit/${sha}))`
  r.write('CHANGELOG.md', `### Features\n${entry(own)}\n${entry(merge)}\n`)
  assert.match(check(r).out, /CHANGELOG\.md:3/)
  assert.equal(check(r, '--fix').code, 0)
  assert.equal(readFileSync(join(r.dir, 'CHANGELOG.md'), 'utf8'), `### Features\n${entry(own)}\n`)
})

test('only the named checks run, and an unknown one is an error', () => {
  const r = repo({ ...config('{ envExample: true, formFieldIds: true }'), '.gitignore': '.env*\n' })
  assert.equal(check(r, 'formFieldIds').code, 0)
  assert.equal(check(r, 'envExample').code, 1)
  assert.equal(check(r, 'nope').code, 2)
  const bad = repo(config('{ envExampel: true }'))
  assert.equal(check(bad).code, 2)
})

/** A repo with this repository's own `vue` linked in, as a Vue project would have it. */
function vueRepo(checks: string, files: Record<string, string>) {
  const r = repo({
    ...config(checks),
    '.gitignore': 'node_modules\n',
    'package.json': '{}',
    ...files,
  })
  mkdirSync(join(r.dir, 'node_modules'))
  symlinkSync(
    dirname(createRequire(import.meta.url).resolve('vue/package.json')),
    join(r.dir, 'node_modules/vue'),
  )
  return r
}

test('vueTemplates: a template that does not parse', () => {
  const r = vueRepo('{ vueTemplates: true }', {
    'app/a.vue': '<template><p @click="a(); b()" /></template>\n',
  })
  assert.equal(check(r).code, 0, check(r).out)
  r.write('app/a.vue', '<template>\n  <p @click="\n    a()\n    b()\n  " />\n</template>\n')
  const out = check(r)
  assert.equal(out.code, 1)
  assert.match(out.out, /app\/a\.vue/)
})

test('vueTemplates: a space between two elements that went onto its own line', () => {
  const r = vueRepo('{ vueTemplates: true }', {
    'app/a.vue': '<template><p><b>0</b> <i>RSD</i></p></template>\n',
  })
  r.write('app/a.vue', '<template><p><b>0</b>\n<i>RSD</i></p></template>\n')
  assert.equal(check(r).code, 0, 'only staged changes are compared')
  r.git('add', '-A')
  const out = check(r)
  assert.equal(out.code, 1)
  assert.match(out.out, /app\/a\.vue: a space between two elements/)
})

test('i18nKeys: a used key that no locale has; keys built at run time are left alone', () => {
  const fake = `const fs = require('node:fs')
const out = process.argv[process.argv.indexOf('--output') + 1]
const missingKeys = JSON.parse(fs.readFileSync('report.json', 'utf8'))
fs.writeFileSync(out, JSON.stringify({ missingKeys }))
`
  const r = repo({
    ...config('{ i18nKeys: true }'),
    '.gitignore': 'node_modules\n',
    'package.json': '{}',
    'report.json': '[{ "path": "type.${x}", "file": "a.vue", "line": 1, "language": "en" }]',
  })
  write(
    r.dir,
    'node_modules/vue-i18n-extract/package.json',
    '{ "bin": { "vue-i18n-extract": "cli.js" } }',
  )
  write(r.dir, 'node_modules/vue-i18n-extract/cli.js', fake)
  assert.equal(check(r).code, 0, check(r).out)
  r.write('report.json', '[{ "path": "home.title", "file": "a.vue", "line": 3, "language": "en" }]')
  const out = check(r)
  assert.equal(out.code, 1)
  assert.match(out.out, /home\.title.*a\.vue:3/)
})

test('kit-flatten-json: nested keys become flat and sorted; other files are left alone', () => {
  const r = repo({ 'en.json': '{ "b": { "y": "2", "x": ["1"] }, "a": "0" }\n', 'note.txt': '{}' })
  const bin = join(import.meta.dirname, '../bin/kit-flatten-json.js')
  const out = spawnSync('node', [bin, 'en.json', 'note.txt'], { cwd: r.dir, encoding: 'utf8' })
  assert.equal(out.status, 0, out.stderr)
  assert.equal(
    readFileSync(join(r.dir, 'en.json'), 'utf8'),
    '{\n  "a": "0",\n  "b.x": [\n    "1"\n  ],\n  "b.y": "2"\n}\n',
  )
  assert.equal(readFileSync(join(r.dir, 'note.txt'), 'utf8'), '{}')
  r.write('bad.json', '{')
  assert.equal(spawnSync('node', [bin, 'bad.json'], { cwd: r.dir }).status, 1)
})

test('the commands run from node_modules, where Node does not strip types itself', () => {
  const r = repo({ ...config('{ envExample: true }'), '.gitignore': 'node_modules\n' })
  const installed = join(r.dir, 'node_modules/gstack-kit')
  for (const part of ['bin', 'lib', 'package.json']) {
    cpSync(join(import.meta.dirname, '..', part), join(installed, part), { recursive: true })
  }
  const out = spawnSync(join(installed, 'bin/kit-check.js'), { cwd: r.dir, encoding: 'utf8' })
  assert.equal(out.status, 0, out.stdout + out.stderr)
  assert.equal(out.stderr, '')
})

test('kit.config.ts is read, types and all', () => {
  const r = repo({
    '.gitignore': '.env*\n',
    'kit.config.ts': 'const on: boolean = true\nexport default { checks: { envExample: on } }\n',
  })
  const out = check(r)
  assert.equal(out.code, 1, out.out)
  assert.match(out.out, /\.env\.example/)
})

const PROFILES = `
create table public.profiles (
  id uuid primary key,
  tenant_id uuid not null,
  full_name text,
  role text not null default 'member'
);
-- a signed-in user may change their own row
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid());
create policy "profiles_read" on public.profiles for select using (true);
`
const SIGNUP = (from: string) => `
create or replace function public.handle_new_user() returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, tenant_id, full_name)
  values (new.id, ${from}, new.raw_user_meta_data ->> 'full_name');
  return new;
end $$;
`

test('supabaseHoles: a user who can change their role, and a sign-up that names its tenant', () => {
  const trusting = SIGNUP(`(new.raw_user_meta_data ->> 'tenant_id')::uuid`)
  catches(
    '{ supabaseHoles: true }',
    {
      'supabase/migrations/1_init.sql': PROFILES + trusting,
      // fixed later: the last word counts
      'supabase/migrations/2_fix.sql':
        'revoke update on public.profiles from authenticated;\ngrant update (full_name) on public.profiles to authenticated;\n' +
        SIGNUP(`(new.raw_app_meta_data ->> 'tenant_id')::uuid`),
    },
    { 'supabase/migrations/2_fix.sql': '' },
    [/1_init\.sql: profiles .*role.*revoke update/, /1_init\.sql: .*handle_new_user.*tenant_id/],
  )
})

test('supabaseHoles: a policy that believes what the user says about themselves; `allow` for a table meant so', () => {
  catches(
    "{ supabaseHoles: { allow: ['seats'] } }",
    {
      'supabase/migrations/1.sql':
        'create table seats (role text);\ncreate policy a on seats using (true);\n' +
        'create table notes (body text);\ncreate policy b on notes for update using (true);\n',
    },
    {
      'supabase/migrations/1.sql':
        "create policy c on notes for select using ((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');\n",
    },
    [/1\.sql: policy c .*user_metadata/],
  )
})

test('supabaseHoles: a `role` that is not the user’s own privilege is left alone', () => {
  const r = repo({
    ...config('{ supabaseHoles: true }'),
    // a contact's job title, behind a company rule; a membership anyone may only read
    'supabase/migrations/1.sql':
      'create table partner_contact (role text);\n' +
      'create policy a on partner_contact for all using (tenant_id = current_tenant_id());\n' +
      'create table tenant_member (profile_id uuid, role text);\n' +
      'create policy b on tenant_member for select using (profile_id = auth.uid());\n' +
      'create policy c on tenant_member as restrictive for all to authenticated using (mfa_ok());\n',
  })
  const out = check(r)
  assert.equal(out.code, 0, out.out)
  // any member of the company writing any profile is worse than their own, not better
  r.write(
    'supabase/migrations/2.sql',
    'create table users (role text);\ncreate policy d on users for update using (tenant_id = current_tenant_id());\n',
  )
  assert.match(check(r).out, /users has a `role` column/)
})
