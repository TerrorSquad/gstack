# ADR-0008: Help pages are Markdown read at build time, not a content module

**Status:** Accepted · **Date:** 2026-12-25

## Context

The app needs a few help pages beside its screens. Nuxt Content was tried: it wants a database in the browser, a
`wasm-unsafe-eval` exception in the security policy and close to 1 MB of WebAssembly.

## Decision

`layers/docs` reads Markdown files at build time and renders them with `marked`.

## Consequences

Small, static and with no policy exception. The HTML is shown as it is, so the source must be files in the
repository, never anything a user writes.
