---
seo:
  title: GStack, one Nuxt starter for every web project
  # Two constraints, both from docus's formatOgDescription:
  #  - Stay under its 150-char budget minus the title (~103 here) and do NOT end
  #    in a period, or it truncates back onto a sentence boundary keeping the
  #    dot, producing a "..png" filename Nitro refuses to write — leaving the
  #    landing page with no OG card at all. The prerender:generate hook in
  #    nuxt.config.ts fails the build if that recurs.
  #  - It strips commas, so separate clauses with · to keep the card readable.
  description: Nuxt 4 starter made for agents · a site or an app · Supabase or D1 or no database
---

::u-page-hero
---
orientation: horizontal
class: grid-surface
---
#headline
Free · MIT · Nuxt 4 · Supabase or Cloudflare D1 · or no database

#title
One starting point for every web project.

#description
A free, MIT-licensed Nuxt 4 starter made for coding agents. Say whether it is a site or an app, where the data
lives, where it is hosted and which features it keeps; the rest is removed. The rules, the lessons and the checks
come along, so they are not explained again in every project.

#links
  :::u-button
  ---
  to: /docs/getting-started/installation
  size: xl
  trailing-icon: i-lucide-arrow-right
  ---
  Get started
  :::

  :::u-button
  ---
  to: https://github.com/TerrorSquad/gstack
  target: _blank
  size: xl
  color: neutral
  variant: subtle
  icon: i-simple-icons-github
  ---
  View on GitHub
  :::

#default
```bash
gh repo create my-app --template TerrorSquad/gstack --private --clone
cd my-app            # or hit "Use this template" on GitHub

pnpm install
pnpm run setup      # pick data, hosting and features; removes the rest
pnpm dev            # http://localhost:3000 (the README it wrote lists the database steps)
```
::

::u-page-section
---
headline: Made for agents
---
#title
What you would otherwise repeat

#description
An agent reads `CLAUDE.md` and finds how to work here, the principles and the traps already met. Rules that a
machine can check are checks, run by a git hook and by `pnpm verify`, so they do not depend on being read.

#default
| Written down | Held by |
| --- | --- |
| Ask only what changes the result, say what was not run | `CLAUDE.md` |
| What is typed survives a reload; a delete can be undone | composables, with browser tests |
| Colours from tokens, both themes readable | `pnpm lint:guards`, axe |
| Every page reachable by keyboard | Ctrl+K, from the same list as the sidebar |
| A new route refuses strangers | a test that asks every route signed out |
| Screens are looked at after visual work | `pnpm look` |
| From a branch to the live site | `pnpm ship` |
::

::u-page-section
---
headline: Demos
---
#title
Two projects, made by one command each

#description
Both were generated from this template and deployed to Cloudflare. By hand: each one's web address and, for the app,
the id of its database.

#default
| Demo | Made with |
| --- | --- |
| [gstack-site.goranninkovic.com](https://gstack-site.goranninkovic.com) | `pnpm run setup --data none --host cloudflare --with all` |
| [gstack-app.goranninkovic.com](https://gstack-app.goranninkovic.com) | `pnpm run setup --data d1 --host cloudflare --with all` |
::

::u-page-section
---
headline: 01 — The guarantee
---
#title
The isolation test

#description
Most starters claim multi-tenancy. This one logs in as a second tenant and
asserts the first tenant's rows are invisible — through the rendered page, the
search box, and the SSR payload. Widen a policy by accident and this goes red.

#default
```ts [e2e/tenant-isolation.spec.ts]
test('a Globex admin cannot see Acme notes', async ({ page }) => {
  await login(page, ADMIN2.email)

  // The seeded Acme secret title must be absent from Globex's notes list.
  await page.goto('/notes')
  await expect(page.getByText(ACME_SECRET_NOTE_TITLE)).toHaveCount(0)
})
```

With Supabase, every table carries a `tenant_id`, and RLS scopes rows through a
`current_tenant_id()` security-definer helper that reads the caller's own
profile. Page-level role gates are UX only — a bug in a component cannot leak
another tenant's data, because the component never had the rows.

:u-button{to="/docs/architecture/multi-tenancy" variant="link" trailing-icon="i-lucide-arrow-right" label="How multi-tenancy works"}
::

::u-page-section
---
headline: 02 — What it looks like
---
#title
The screens you don't have to build

#description
Dashboard, notes CRUD, tenant admin with invites and impersonation, billing,
account with avatar upload, pricing, changelog and a feedback widget — all in
the template on the first run, in both themes and on mobile.

#default
:u-button{to="/screens" size="lg" trailing-icon="i-lucide-arrow-right" label="See the screens"}
::

::u-page-section
---
headline: 03 — Batteries included
---
#title
Every subsystem is one env flag

#description
Nothing half-works. Each subsystem is fully wired and switched off until you set
its flag, so a bare clone runs end-to-end with **zero third-party accounts** —
Supabase runs locally in Docker.

#default
| Subsystem | Flag | Needs an account |
| --- | --- | --- |
| Supabase — Postgres, Auth, RLS, Storage | *core, always on* | No (local via Docker) |
| Feedback widget → your own DB | `NUXT_PUBLIC_FEEDBACK_ENABLED` | No |
| Billing — checkout, portal, webhooks | `NUXT_PUBLIC_BILLING_ENABLED` | Polar |

Six more — OAuth, notifications, analytics, the onboarding tour, error tracking
and log forwarding — are on :u-button{to="/stack" variant="link" class="!p-0" label="the stack page"}.

`pnpm run setup` keeps what you pick, `pnpm run doctor` verifies it, and both read the
same manifest — so a subsystem can't be half-configured without one of them
saying so.

:u-button{to="/docs/getting-started/configuration" variant="link" trailing-icon="i-lucide-arrow-right" label="Configuration reference"}
::

::u-page-section
---
headline: 04 — Proof, not adjectives
---
#title
What CI won't let you break

#description
The interesting part of a starter isn't what it ships on day one, it's what it
refuses to let you regress on day ninety.

#default
| Gate | What it catches |
| --- | --- |
| `pnpm lint` | oxlint + oxfmt, auto-fixing on pre-commit |
| `pnpm lint:i18n` | a key added to `en` but not `sr`, or a key nothing uses |
| `pnpm test` | logic + the email-shell drift test: auth templates that no longer match their generator |
| `pnpm typecheck` | a query that under-selects, against types generated from the live schema |
| `pnpm test:e2e` | tenant isolation, auth flows, notes CRUD |
| axe, twice daily | contrast and landmark failures, on every page, in **both** light and dark |

Releases are cut by release-please from conventional commits; the user-facing
changelog is curated separately, so shipping a refactor doesn't spam your users.
::

::u-page-section
---
headline: 05 — What else is in the box
title: The parts you would otherwise build twice
description: Independent Nuxt layers over a shared design system, and the unglamorous work that usually gets deferred until it hurts.
features:
  - title: Type-safe end to end
    description: Postgres schema → generated types → composables → UI. No ORM. Change a column and the build tells you every call site that cared.
    icon: i-lucide-shield-check
  - title: Auth that survives SSR
    description: Email/password plus GitHub and Google OAuth, password reset, confirmation, and a role-aware global middleware instead of the Supabase module's redirect.
    icon: i-lucide-key-round
  - title: One email shell
    description: Transactional mail and the Supabase auth templates render from the same generated shell, so the branding can't drift. A unit test fails if it does.
    icon: i-lucide-mail
  - title: Bilingual from the start
    description: English and Serbian, with key parity enforced in CI. Dynamic keys are written so the usage checker can still resolve them.
    icon: i-lucide-languages
  - title: Portable deploy
    description: Vercel with Supabase, Cloudflare Workers with D1 or for a plain site. Both databases run locally.
    icon: i-lucide-cloud
  - title: Decisions on the record
    description: The reversible-but-significant choices — Polar over Stripe, no ORM yet, layers over a monorepo — are written down as ADRs with their trade-offs.
    icon: i-lucide-file-text
---
::

::u-page-section
---
headline: 06 — In the wild
---
#title
Someone built a real product on it in 13 days

#description
[job-finder](https://goranninkovic.com/projects/job-finder) is a multi-tenant
product that reads company ATS boards, scores every posting against your CV with
an LLM, and drafts the application material. Tenancy, auth, billing, email and
the admin surface came from GStack on day one, so the 13 days went on the part
that was actually the product.

That is the whole claim being made here: not that the starter is clever, but
that the work it removes is work you would otherwise do before writing a line
of your own.
::

::u-page-section
---
links:
  - label: Read the docs
    to: /docs/getting-started/introduction
    size: xl
    trailingIcon: i-lucide-arrow-right
  - label: Browse the decisions
    to: /docs/reference/decisions
    size: xl
    color: neutral
    variant: subtle
---
#title
Free and MIT licensed

#description
Clone it, rename it with one command, and start building your product instead of
its scaffolding.
::
