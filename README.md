<div align="center">

<img src="public/favicon.svg" alt="" width="96" height="96">

# GStack

**One starting point for every web project, made for agents to build on.**

Nuxt 4 with Supabase on Vercel, with Better Auth and D1 on Cloudflare, or a static site with no database. One command
asks which, removes the rest, and leaves a project with its tests, its rules and its guides already in place.

[Docs](https://gstack.goranninkovic.com) · [Live app](https://gstack-app.goranninkovic.com) · [Live site](https://gstack-site.goranninkovic.com) · [Quick start](#quick-start) · [What it does](#what-it-does) · [Never](#what-it-will-never-do) · [Releases](../../releases) · [Contributing](#contributing)

![Licence](https://img.shields.io/github/license/TerrorSquad/gstack)
![Latest release](https://img.shields.io/github/v/release/TerrorSquad/gstack?filter=gstack-*)
![Node 26](https://img.shields.io/badge/node-26-339933)

</div>

|                                                |                                                   |
| ---------------------------------------------- | ------------------------------------------------- |
| ![Landing](docs/screenshots/landing-light.png) | ![Dashboard](docs/screenshots/dashboard-dark.png) |
| ![Notes](docs/screenshots/notes-light.png)     | ![Admin](docs/screenshots/admin-dark.png)         |

## Why

A new idea should not start with the same decisions again: how people sign in, who may see what, where a secret goes,
what a button does while it works. GStack holds those decisions, taken from apps that shipped, as code, checks and
written rules an agent reads before it changes anything. Most starters give you the code and leave the rules to you.

What it is and why: [docs/gstack.md](docs/gstack.md). What is built and what is next: [docs/roadmap.md](docs/roadmap.md).

## Quick start

It is a GitHub **template repository**, so make your own repository from it rather than forking:

```bash
gh repo create my-app --template TerrorSquad/gstack --private --clone && cd my-app
# or without a GitHub account: pnpm dlx degit TerrorSquad/gstack my-app && cd my-app && git init
pnpm install
pnpm run setup      # site or app? Supabase or D1? which features? public or private?
```

`setup` removes what you did not pick and writes a README with the commands for what is left. An agent answers it with
flags: see [SETUP.md](SETUP.md).

To run the starter itself, with everything in it (Supabase, needs Docker):

```bash
cp .env.example .env          # fill in after `pnpm supabase start`
pnpm supabase start           # local Postgres + Auth
pnpm db:reset                 # migrations and a demo organisation
pnpm db:types                 # the typed client, from the live schema
pnpm dev                      # http://localhost:3000
```

Demo logins: `admin@example.com` and `member@example.com`, password `Demo123!Demo123`.

## What it does

### Sign-in and accounts

<img src="docs/screenshots/account-light.png" alt="The account page: profile, password, two-factor login and sessions" width="720">

- **Sign-in**: email and password, GitHub and Google, confirmation and reset.
- **Two-factor login** with recovery codes, signed-in sessions, idle sign-out.
- **Preferences** that follow the account: language, theme, accent, typeface, text size, contrast, motion.
- **Leaving**: account export and deletion, by the person themself.

### Data, roles and organisations

<img src="docs/screenshots/notes-light.png" alt="The notes list, the example of data each organisation keeps to itself" width="720">

- **Organisations**: on Supabase every table is walled off by row rules, proven by a tenant-isolation test.
- **Roles**: member and admin, decided where the data is, never by the page.
- **One example to copy**: `notes`, with its list, form, drafts that survive a reload, and undo.
- **D1**: Better Auth and Cloudflare D1 on Workers, one account per person.

### Running it

<img src="docs/screenshots/admin-light.png" alt="The admin page: people, their roles and invitations" width="720">

- **Admin**: invite, set a role, ban, delete, sign in as.
- **Billing**: Polar checkout, customer portal, webhook and plan gating.
- **Notifications and mail**: an in-app feed, and email through Resend with a preview page.
- **Feedback** from inside the app, with a picture of the screen; `pnpm inbox` reads it.
- **Seeing what happens**: Sentry, log forwarding, PostHog and feature flags.

### Public pages

<img src="docs/screenshots/changelog-light.png" alt="The page that says what is new" width="720">

- **Pages**: landing, pricing, terms, privacy, contact, what is new, roadmap, help written in Markdown.
- **Found and shared**: sitemap, canonical links, link preview pictures.
- **Two languages**, English and Serbian, held complete by a check.
- **First-run tour**.

### For agents

- **Rules it reads**: `CLAUDE.md`, [principles](docs/principles.md), [lessons](docs/lessons.md), [DESIGN.md](DESIGN.md), and skills in `.claude/skills/`.
- **Guards**: `kit-check` rules and hooks that refuse a commit that breaks a rule or a command that would wipe a database.
- **The app for agents**: API keys for a read-only `/api/v1`, and an MCP server at `/mcp`.
- **One command to prove it**: `pnpm verify`.

## What it will never do

- **Ask another company's server for anything out of the box.** `e2e/public.spec.ts` checks every public page.
- **Send, track or charge anything nobody switched on.** Each such feature is off until its key or flag is set.
- **Let the page decide who sees data.** Row rules or the server do; `e2e/tenant-isolation.spec.ts` checks it.
- **Lose what you typed** to a reload or a failed request, where a form keeps a draft (`useDraft`).

## Measured, not felt

Only numbers a check holds.

| What                                   | Limit                        | Held by              |
| -------------------------------------- | ---------------------------- | -------------------- |
| All JavaScript, gzipped                | 700 KB (warns at 620 KB)     | `pnpm size`          |
| Largest single chunk, gzipped          | 340 KB                       | `pnpm size`          |
| All CSS, gzipped                       | 45 KB                        | `pnpm size`          |
| Unit test coverage of the logic        | 100%                         | `pnpm test:coverage` |
| Accessibility of pages, light and dark | no axe violations at WCAG AA | `pnpm test:e2e`      |

## Deploy and configure

Go through [docs/going-live.md](docs/going-live.md) before strangers use it.

- **Notification mail**: `NUXT_PUBLIC_NOTIFICATIONS_ENABLED=true`, `NUXT_RESEND_KEY`,
  `NUXT_NOTIFICATION_WEBHOOK_SECRET`, and a Supabase database webhook on `notifications` INSERT that posts to
  `/api/hooks/notification-email` with the secret header.
- **Social sign-in**: enable `[auth.external.github]` or `[auth.external.google]` in `supabase/config.toml` and set the
  client id and secret (see `.env.example`).
- **Sentry**: `NUXT_PUBLIC_SENTRY_DSN`, and org and project in `nuxt.config.ts`.
- **An admin**: whoever registers is their organisation's admin. To promote someone else:
  `update public.profiles set role = 'admin' where email = 'you@example.com';`

## Check it

```bash
pnpm verify            # everything that must be green before a merge
pnpm test              # unit tests
pnpm test:e2e          # browser and accessibility tests (needs seeded local Supabase)
pnpm lint / pnpm fmt
pnpm screenshots       # the pictures above, every route in both themes
```

## Contributing

[How to contribute](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Report a security hole](SECURITY.md) ·
[Decisions](docs/adr) · [Contributors](../../graphs/contributors)

Branding is generic; `pnpm run setup` puts your project's name in its place. `CHANGELOG.md` is written by
release-please; what people read at `/changelog` is `app/utils/changelog.ts`.

## Credits

Icons: [Lucide](https://lucide.dev) (ISC) and [Simple Icons](https://simpleicons.org) (CC0). The typefaces are under
the SIL Open Font License. The people in the screenshots are made up by Faker.

## License

[MIT](LICENSE)
