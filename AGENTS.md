# Working on DardaTech UI

This repository is the source of truth for the shared dashboard presentation used by Docsrc and other DardaTech services. Start with [README.md](README.md) for the public markup, token and browser API contracts. The runnable [example](examples/dashboard.html) is the reference integration. It has no backend and uses fixture content.

- Put cross-service typography, theme palettes, responsive layout and repeatable controls in `assets/`. Put service workflows, routing, authentication, API calls and domain-specific views in the consumer. Keep `ui.css` usable without the dashboard layer for smaller clients.
- Keep the distributed assets usable without a bundler, a CDN, inline script, or runtime requests outside the service origin. Serve the styles, scripts and fonts together. Keep local-font fallbacks and bundled license notices with the font assets.
- Prefer existing classes, tokens and native elements. Buttons remain visibly bounded, including quiet and destructive actions. Preserve keyboard operation, focus visibility, status text, touch targets and narrow layout. For theme-specific changes, keep the current theme choice and identifiers stable so consumers retain saved preferences.
- Use `.card-grid` for dashboard tiles. Visible cards fill every row in reading order, including when optional cards disappear. Use `hidden` or omit unavailable cards and leave placement to the shared CSS.
- Put the bulk checkbox in `.reader-selection` above the items and use `.reader-checkbox` for it and each item. Keep batch selection directly available from the list or feed.
- Extend the example for a new reusable component and verify it at desktop and phone widths. Run `npm test` with Playwright Chromium. For a change used by Docsrc, also run its dashboard integration tests with the updated gitlink.
- Consumers pin an HTTPS submodule at a reviewed commit of this repository. Make shared changes here first, then update the consumer pin and rerun its tests. When adopting the library in a new service, document its asset mount, pinned revision and update command in that service’s agent instructions.
