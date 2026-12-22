# The documentation site

The text is in `../docs/*.md`. Edit it there: `src/content/docs/` is made from it by
`scripts/sync-docs.mjs`, which also holds the order, titles and descriptions of the pages.

Built with [Nimbus](https://nimbus-docs.com), served at `appulse.software/thisone/docs`. This folder is
not part of the pnpm workspace and has its own lockfile.

```bash
pnpm install
pnpm dev
pnpm build && pnpm typecheck
pnpm run deploy     # the Worker `thisone-docs`
```
