# Lessons: traps already met

What cost time in apps on this stack. Read the part for the tool before fighting it. Add an entry when something
was not obvious and cost a wrong turn: the symptom first, then what to do. When a bug is in a dependency, open an
issue upstream and link it here.

## Nuxt and Vue

- **A link renders as dead text.** `<component :is="'NuxtLink'">` does not make an anchor. Use `<NuxtLink>` with
  `v-if`.
- **Typecheck fails on a click handler** such as `@click="open = true"`: the assignment leaks as the return type.
  Use a named function.
- **The dev server stops starting while lint and typecheck pass**: a `//` comment in a `<style>` block. Those tools
  never compile styles; after bulk edits of `.vue` files, build or run the browser tests.
- **A dark-mode style does nothing**: scoped `:global(.dark) .x` fails silently. Use `dark:` classes or an unscoped
  rule.
- **A select breaks the page**: `USelect` takes no empty string as a value. Use a placeholder value and drop it
  before sending.
- **An icon is blank in production**: it is not in the bundle. Add it to the icon list in the config.
- **It works in dev and breaks when built**: check hydration and ids against a production build first.
- **A text with `@` breaks a language file**: vue-i18n reads it as a link to another message. Write `{'@'}`.
- **Server code reads another host's address**: build links in mail from the configured site address, never from
  the request's `Origin`.
- **A generated page names `localhost`**: while generating, the request comes from the machine that generates. Take the
  origin from the site setting there (`import.meta.prerender`).

## Browser tests (Playwright)

- **A flag "should" apply and does not**: a server already on the port is reused, and it ignores `webServer.env`.
  Restart it with `pnpm e2e:server`.
- **"Timed out waiting for webServer"** is usually a compile error. Read the server's log before retrying.
- **A new spec never runs**: it is in no project's `testMatch`, and nothing says so.
- **An "it is gone" test passes on a broken page**: assert something visible first.
- **Specs pass alone and fail together**: they share data. Restore the seeded values afterwards, not a copy taken
  before the test.
- **A changed screen keeps its old picture**: `--update-snapshots` rewrites only what fails the tolerance. Delete
  the pictures first.
- **It passes here and fails on a clean machine**: the local database has collected rows. Reset it and run again.

<!-- strip:supabase -->

## Supabase

- **Signing in bounces back to the login page**: `signInWithPassword` resolves before the auth listener fires. Keep
  the explicit sync in the auth store.
- **Production sign-in links break after a config push**: `supabase config push` sends the whole auth block,
  localhost addresses included. Change mail templates in the dashboard.
- **An invite or recovery link says "expired"**: the two arrive differently (`?code=` in the same browser, or
  tokens in the hash). Handle both.
- **A write changes far more rows than were read**: a filter on an embedded table narrows only what comes back, not
  what is updated or deleted. Read the ids, then write by id.
- **A type regeneration leaves an error message in the types file**: the script overwrites on failure. Check the
  diff.
- **Queries slow down with many rows**: a policy that calls a helper function runs it per row. Wrap it:
  `(select public.current_tenant_id())`.
- **A new table returns nothing locally**: grant it explicitly; then check the policies.

<!-- /strip:supabase -->
<!-- strip:d1 -->

## Cloudflare D1

- **The Worker builds locally and fails deployed**: check the CPU limit of the plan before blaming the code;
  password hashing is the usual cost.
- **Test settings do not reach the Worker**: Wrangler passes process variables only with
  `CLOUDFLARE_INCLUDE_PROCESS_ENV=true`.
- **One of two quick saves disappears**: the route read the row, merged in code and wrote it back. Merge in the
  statement (`json_patch`, `returning`) so the database does it.

<!-- /strip:d1 -->

## Changing things

- **Types or packages vanish after trying something in a copy**: a copy whose `node_modules` is a link to yours
  rewrites yours when anything installs there. Give a copy its own install; if it happened, delete `node_modules`
  and install again.
- **Before changing a rule, grep for its twins**, including the words on screen: a sentence that claims something
  is a second copy of the rule that computes it.
- **After a destructive write, count the rows** in the database. A response and a toast can both be right while the
  wrong rows are gone.
- **Dump the table before dropping it or a column in production**, and never edit a migration that has run.
- **A production script that destroys makes you type the host name**, not "yes".
- **Merge commits can double changelog entries**: give the merge its own subject and an empty body.
