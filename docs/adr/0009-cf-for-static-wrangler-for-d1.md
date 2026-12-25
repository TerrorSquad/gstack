# ADR-0009: A plain site deploys with `cf`, a project on D1 with Wrangler

**Status:** Accepted · **Date:** 2026-12-25

## Context

`cf` is Cloudflare's new CLI and the one they recommend. For Nuxt it builds with the Vite server builder, which
does not support `server/` routes, middleware or plugins, and `cf migrate` says to keep Wrangler for such a project.

## Decision

A static site has `cloudflare.config.ts` and `cf deploy .output/public`. A project on D1 keeps `wrangler.jsonc` and
Wrangler for development, build and deploy. `cf` resource commands may be used beside it.

## Consequences

Two tools until Nuxt can produce what `cf` builds. Try `cf migrate --dry-run` again when Nuxt or Nitro moves.
