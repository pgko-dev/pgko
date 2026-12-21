# Package releases

All public packages publish under `@pgko.dev` and share one version. The release list and build order live in `scripts/packages.ts`. Internal application changes do not require npm publication.

## Prepare a release

From the repository root, replace `<version>` with the chosen version:

```sh
bun run version:packages <version>
bun run release:check
```

Review and commit the generated changes, then push a matching `v<version>` tag.

`release:check` builds and tests packages and runs `pack:check`. The latter extracts the generated tarballs with `Bun.Archive`, checks their contents and dependency versions, loads exports under Node and Bun, and checks browser and Bun TypeScript consumers.

## Publication

[`publish.yml`](../.github/workflows/publish.yml) publishes matching `v*` tags from `pgko-dev/pgko`. Manual dispatch also requires a version tag. Each package needs npm trusted publishing configured for this workflow.

The workflow packs artifacts and publishes in dependency order:

- Stable versions use the `latest` dist-tag.
- Versions containing a prerelease suffix use `next`.
- An existing version is skipped only when its tarball integrity matches.
- Different contents at an existing version require a new version.

After publishing, the workflow waits for all package versions to become installable from npm. On a partial failure, inspect the registry and workflow result before retrying.

## Consumers

When consuming a published release, update related `@pgko.dev/*` dependencies together to the new version.
