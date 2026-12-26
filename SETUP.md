# Setup

You just created a repo from the GStack template. Here's how to make it yours.

## 1. Make the project

```bash
pnpm install
pnpm run setup
```

`setup` asks what you are building, removes what you did not pick (files, packages, settings, texts), names the
project, writes `.env` and a short README of its own. It runs once, on a tree with nothing uncommitted.

| Question         | Answers                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Site or app?     | a site has no database and no sign-in                                                                                        |
| Data and sign-in | Supabase on Vercel, or Better Auth with Cloudflare D1 on Workers                                                             |
| Hosting          | asked for a site: Cloudflare or Vercel                                                                                       |
| Features to keep | pricing, terms, what's new, roadmap, help pages, analytics, feedback, tour; with Supabase also admin, billing, notifications |
| Name and line    | what it is called, and one line that says what it is                                                                         |
| Public code?     | yes adds licence, contributing and security sections to the README, with their files                                         |

An agent answers with flags:

```bash
pnpm run setup --data d1 --host cloudflare --with feedback,changelog --name "My App" \
  --description "Does one thing well." --public --yes
```

With `--yes`, every feature `--with` does not name is removed; `--with all` keeps them all.

Then look through `git status`, commit, and follow the README it wrote.

## 2. By hand

- **Brand colour**: the `--color-brand-*` scale in `layers/ui/app/assets/css/main.css`.
- **Favicon**: `public/favicon.svg`.
- **Licence**: the copyright holder in `LICENSE`.

## 3. Extras that need a key

Off until set (see `.env.example`): social sign-in, mail, Sentry, BetterStack, PostHog, billing.

## 4. Deploy

The new README has the steps for what you picked. With Supabase and Vercel, put the functions in the database's region
(`nitro.vercel.functions.regions` in `nuxt.config.ts`), then `pnpm vercel:keys <project-ref>` copies the hosted keys
into Vercel without printing them. `pnpm run doctor` says which secrets are still missing.

Before strangers use it, go through [`docs/going-live.md`](docs/going-live.md).

## 5. Make it a template (maintainers only)

In GitHub repo **Settings → General → Template repository**, tick the box so
others can "Use this template".

---

Next steps and open decisions live in [`docs/roadmap.md`](docs/roadmap.md) and
[`docs/adr/`](docs/adr/).
