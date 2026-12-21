# pgko

## Goal

Deliver the requested experience across affected apps and public packages. Keep credentials,
private implementation details and private links out of public source and artifacts. Treat
`PUBLIC_*` values as public. Only the exported public OpenAPI contract belongs in `apps/openapi`.

## Deliverables

- Install from the root. Use `catalog:` for external dependency versions and `workspace:*` for local packages.
- Edit route sources and regenerate `apps/web/src/routeTree.gen.ts` through the router. For bindings,
  edit `apps/worker/wrangler.toml` and run `bun run --cwd apps/worker types`.
- Update affected docs. Use Conventional Commits scoped to workspace directories or `repo`.
  Follow [releases](docs/releases.md) for coordinated package releases. App-only changes need no npm release.
- Keep public API documentation exclusively in the existing OpenAPI Reference. Import the exported
  contract into `apps/openapi`. Do not duplicate endpoint documentation in Markdown or READMEs.

## Acceptance criteria

Package exports read `dist`. Build affected packages before exercising their consumers. Choose relevant
checks from `bun run lint`, `bun run tsc`, `bun run test` and `bun run build`. For UI changes verify
the affected flow, including keyboard access and relevant viewport sizes.
