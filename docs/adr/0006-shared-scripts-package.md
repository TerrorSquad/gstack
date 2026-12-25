# ADR-0006: Shared scripts are one package, taken by git tag

**Status:** Accepted · **Date:** 2026-12-25

## Context

The same dev scripts (affected-only tests, guards, size budget, release, database helpers) were copied from project
to project, and each copy drifted and was fixed separately.

## Decision

They live in `packages/kit` as `gstack-kit`, in TypeScript. A project depends on a released tag of the repository
(`github:…#kit-vX.Y.Z&path:/packages/kit`) and configures it in one `kit.config.ts`. A project made from the
template keeps the dependency, not the source.

## Consequences

A fix is made once and each project takes it by moving its tag. The package ships JavaScript entry points that load
the TypeScript, because Node does not strip types under `node_modules`. A project that does not move its tag keeps
the old behaviour, which is the point.
