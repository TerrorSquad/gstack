# Going live

What a new app still needs before strangers use it. Go through it once, on the deployed site.

## Every app

- Replace the text on the privacy page with what the app really collects, and say who runs it.

<!-- strip:terms -->

- Do the same for the terms page.

<!-- /strip:terms -->

- Set `NUXT_PUBLIC_SITE_URL` and `NUXT_PUBLIC_CONTACT_EMAIL`.

<!-- strip:data -->

- Sign up with a real address that is not yours, reset its password, download its data, delete it.

<!-- /strip:data -->
<!-- strip:feedback -->

- If feedback is on: screenshots can show people's data. Say so on the privacy page, and delete old reports. For
  `pnpm inbox` against production, give it that database's address and key, never committed.

<!-- /strip:feedback -->
<!-- strip:supabase -->

## Supabase

- **Set up your own SMTP server** (Authentication, Emails). The built-in one writes only to your team's addresses,
  a few times an hour, so nobody else can confirm an account or reset a password.
- **Set the site address and the redirect list** in the dashboard. Do not use `supabase config push`: it sends the
  localhost addresses too. Check there that two-factor codes are switched on.
- **Know what the free plan does**: it pauses a project that is quiet for a week, and it takes no backups. Pay for
  the next plan, or run `pnpm supabase db dump` on a schedule and try restoring from it once.
- Leave `NUXT_PUBLIC_SHOW_DEMO_ACCOUNTS` off.

<!-- /strip:supabase -->
<!-- strip:d1 -->

## Cloudflare D1

- **Set `NUXT_RESEND_KEY` and `NUXT_MAIL_FROM`**, or no reset mail is sent: the link only reaches the server's log.
- **Check the Workers plan's CPU limit**: password hashing is the usual thing that goes over it.
- **Try a restore** from D1 Time Travel once, so you know how it goes before you need it.

<!-- /strip:d1 -->
<!-- strip:vercel -->

## Vercel

- **The free Hobby plan is for non-commercial use.** An app that earns money needs a paid plan.

<!-- /strip:vercel -->
