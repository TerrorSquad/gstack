# ADR-0007: A project is made by removing what was not picked

**Status:** Accepted · **Date:** 2026-12-25

## Context

The template serves a plain site, an app on Supabase and an app on Cloudflare D1. Flags that leave unused code in
place mislead readers, agents most of all.

## Decision

`pnpm run setup` deletes what was not picked: whole files and layers listed in `scripts/strip.ts`, and lines
between `strip:<tag>` comments in shared files. What only one choice needs sits in `sets/<name>/` and is copied in.
`pnpm check:sets` makes every choice and runs its own checks and browser tests.

## Consequences

A made project reads as if written for its choice. The price is that every shared file must be marked correctly,
and only `check:sets` proves it.
