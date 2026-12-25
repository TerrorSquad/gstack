## Database and sign-in

Better Auth on Cloudflare D1, running on Workers (`wrangler.jsonc` binds the database as `DB`).

- **`layers/d1`** holds what talks to the database from the app: the auth store, the data composables
  (`useNotes`, `useAccount`, …) and the server routes. Pages call those. A new data composable goes here.
- **Nothing in the database protects a row.** Every route starts with `requireUser(event)` and filters by
  `user.id`; `server/utils/access.test.ts` fails on a route that neither asks nor is on its short public list.
- Plain SQL with bound parameters. A change to the tables is a new file in `migrations/`; `pnpm db:migrate`
  applies it locally, `pnpm deploy:prod` on Cloudflare. Better Auth's own tables are checked by `auth.test.ts`.
- Roles are `member` and `admin`; the first admin is made with one SQL command (`.env.example`).
- A social login to an account with two-factor on is refused: Better Auth asks for the code after a password only.
