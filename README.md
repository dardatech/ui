# DardaTech UI

Shared browser assets for service dashboards. The first consumer is Docsrc. Use native HTML with the styles and small browser controllers in `assets/` from any server stack. The production assets have no build step, remote fonts, CDN, or JavaScript dependencies.

## Add it to a service

1. Pin this public repository as an HTTPS Git submodule. Run `git submodule update --init --recursive` and package only `assets/` including notices and fonts. Serve that directory from the installed application. Never mount the checkout or follow the upstream branch at runtime.
2. Serve the assets over the service’s own origin. Use `text/css` for CSS, `text/javascript` for JavaScript, and `font/woff2` for fonts. Load `ui.css` first, `dashboard.css` second, then the service stylesheet. Add `dashboard.js` before the service script when using the controllers. For a small surface such as a browser-extension popup, `ui.css` works on its own.
3. Adapt [the standalone dashboard](examples/dashboard.html) and [its initialization script](examples/dashboard.js). Give every form control a label, maintain `aria-current` or `aria-pressed` in your router, and keep the skip link and focusable content target. The service owns its routes, data loading, and actions.

```html
<link rel="stylesheet" href="/assets/ui/ui.css">
<link rel="stylesheet" href="/assets/ui/dashboard.css">
<link rel="stylesheet" href="/assets/service.css">
<script src="/assets/ui/dashboard.js" defer></script>
<script src="/assets/service.js" defer></script>
```

Use `DardaUI.createModelPickers({load, scope})` with the example markup. Supply an async catalog loader and an optional function returning the current authorization scope or null. Call initModelPicker(prefix), setModelSelection(prefix, value), modelSelection(prefix), remove(prefix) on unmount and destroy() on teardown. Use choiceSlider(parent, label, choices, value, format, exactLabel) and persist read() directly.

## Shared markup

| Use | Markup contract |
| --- | --- |
| Shell | `.dashboard-shell` contains `.sidebar` and `.workspace`. Use `.brand`, `.dashboard-nav`, `.nav-group` and `.sidebar-footer` on the left, and `.topbar`, `.breadcrumb`, `.workspace-controls`, `.workspace-content` and `.dashboard-page` for the workspace. Add an optional `.section-picker` button with `aria-expanded="false"` and `aria-controls` pointing to the navigation. `.dashboard-shortcuts` is an optional mobile navigation row. |
| Actions and forms | Native buttons with `.primary`, `.quiet`, or `.danger`; use `a.action-link` for navigation that uses button styling; labeled inputs; `.toolbar` for grouped actions and `.form-grid` for two-column forms. A `.disclosure` is a native `details` with a `summary` first child. |
| Expanding textareas | Use `class="fit-textarea"` and a placeholder (a single space if no hint is needed) on a labeled `textarea`. Keep its existing `rows` for the empty state. The browser fits the nonempty value, including wrapped lines, where `field-sizing` is supported. |
| Icon and label buttons | Use `.icon-label-button` on a native button with a decorative `.icon-label-button-icon` and a visible `.icon-label-button-label`. Give the button an `aria-label` matching the visible label. Inside `.table-scroll`, the label stays on one line and the button switches to a centered 44 × 44 px icon at viewport widths of 480 px and below. |
| Icon-only buttons | Use `.icon-button` on a native button with an accessible name and a single decorative icon. The button centers the icon within its available size. |
| Tabs and filters | `.dashboard-tabs` wraps native buttons. Use `aria-pressed` for view filters, or implement the tablist keyboard pattern and `aria-selected` for tabs. Inside `.queue-toolbar`, place the labeled input, submit button and optional `.disclosure-trigger.queue-filter-toggle` button in `.queue-search`. Put the expandable `.toolbar.filter-form.queue-filter-options` panel immediately after the row, with `hidden` initially. |
| Cards and status | `.card`, `.rows`, `.page-heading`, `.panel-heading`, `.status-title`, `.state-pill`, and `.panel-actions`. A panel heading can opt out of Terminal uppercase with `data-heading-case="original"`. Use `data-tone="good"`, `"info"`, `"warn"`, `"danger"`, or `"accent"` on badges and pair color with a text label. |
| Data and reading | `.metric-grid` with `.metric-card`, `.metric-label` and `.metric-value`, `.count-strip`, `.detail-list` on a `dl`, and `.table-scroll` around a native table. Give scrollable wrappers `tabindex="0"`, `role="region"` and a name via `aria-labelledby` (using the nearby heading) or `aria-label` so keyboard users can reach the region and scroll horizontally. Use `.rendered-markdown` on sanitized document HTML and `.reading-text` on plain-text excerpts. The library styles Markdown output and does not parse it. |

`ui.css` owns the base tokens, form controls and focus states. `dashboard.css` adds typography, palettes, and dashboard components. It applies dashboard typography to the document root, so load it on dashboard pages. Service-specific extensions should use their own classes and the shared properties such as `--surface`, `--text`, `--muted`, `--accent`, `--border`, `--radius`, and `--dashboard-meta-size`.

Server-rendered pages can use an `h1` in `.page-heading` and an `h2` directly in `.panel-heading`. Add `.workbench` to the root to opt into the compact dashboard typography. Use `.form-wide` on a direct child of `.form-grid` to span the grid.

Use `.card-grid` for groups of dashboard tiles. Put cards directly in the grid in reading order. Paired cards share a row height, an unpaired last card spans both columns, and narrow screens stack cards at full width. Use the native `hidden` attribute or omit unavailable cards so the layout closes up automatically. Place independently full-width panels outside the grid, and let the grid own card positioning and spacing.

## Browser API

`dashboard.js` exports `window.DardaUI`. Call these from the service’s deferred script once the markup is present.

- `mountAppearance({themeSelect, layoutSelect?, readingSelect?, readingPanel?, storagePrefix})` populates a native appearance select and an optional reading-font select. It writes `data-theme`, `data-terminal-palette`, and `data-terminal-reading-font` on the root. Choose a stable prefix per service. An existing service can preserve its preferences by retaining its prefix, as Docsrc does with `docsrc`. System, Light and Dark sit alongside the terminal palettes, including Solarized and Terminal. Mark any optional Bloomberg fallback help with `data-bloomberg-font-help`.
- `bindSectionPicker(button, {controls?, mobileHost?})` toggles the sidebar disclosure and restores focus on Escape. To move controls into the mobile menu, mark the header `.topbar.compact-topbar` and pass its `.workspace-controls` and the sidebar’s `.mobile-workspace-controls`. Include both the navigation and the mobile host IDs in the button’s `aria-controls`. A service handling in-page navigation can collapse the menu by setting `aria-expanded="false"` after navigation.
- `bindDisclosure(button, panel)` connects an action-row disclosure button to its panel and returns a setter that accepts `true` to open or `false` to close. Start with `aria-expanded="false"` on the button and `hidden` on the panel. Use the setter to close the panel after submitting its form.
- `bindSearchSuggestions(input, list, {suggest, choose})` adds keyboard and pointer selection to a labeled search field. Place the input and a named `ul.search-suggestions` with a unique ID in `.search-suggestions-field`. Return a bounded array of choices with `label` and optional `detail` from `suggest(term)`. The library passes the selected choice to `choose(choice)`. The returned `refresh()` and `close()` methods let the service update results after loading data or clear them during navigation. Enter submits the ordinary form when a suggestion has no active selection.
- `openDialog(dialog)` opens a native modal with a close button and backdrop dismissal. Give the dialog an accessible title using `aria-labelledby` or `aria-label`. A direct child `button.dialog-close` supplies a custom close control. A `cancel` listener can prevent dismissal via that button, Escape, or the backdrop. `closeDialogs(scope?)` closes open dialogs during teardown.
- `bindDirectoryBrowser(dialog, {searchAll})` binds the directory markup in the example and returns `open(root, options)`. Entries have a `label`, optional `detail` and searchable `keywords` array, an optional `children` array or async loader, and an optional `open` callback. Set `searchPriority` on an entry to break ties in matching quality within a branch. The root has an array of children. Set `branch` to the index of a root directory to start inside it, and `selected` to the initial row there. `rootSelected` sets the highlighted row at the root. Use arrows or h/j/k/l to browse, Home and End to jump through a level, Enter to open a destination, and Escape to dismiss. Press f to find destinations by their path or keywords in any word order, or pass `startFinding: true` to open with the search field focused. Find normally starts within the branch being browsed. Set `searchAll: true` to search the whole tree and favor the root child at `preferredBranch` (defaults to `branch`) unless the query names another branch. Use arrow keys from the search field, or Tab into the results to use j/k. Escape returns to the previous directory selection.
- `createMeter(parent, label, value, max, display?)` returns a progress row. `updateMeter(row, value, max, display?)` updates it. Supply `null` when the total is unknown. The progress element carries the accessible name and value.
- To show progress along the bottom of a reader header, add `.reader-task-header` to the header and `.meter-strip` to its direct meter child. Show or hide the meter with `hidden`. The strip keeps the existing header controls accessible and leaves the reading position in place.
- `fitTextarea(textarea)` applies the expanding textarea markup to a field created in JavaScript and preserves its placeholder when present. It works for both prefilled values and user input.
- `mountChoiceChips(fieldset, {label, addLabel, options, selected, key, maxLength})` builds a labeled text entry and a group of toggle buttons. Use `values()` to read the selection and `addPending()` to include text still in the input when saving a form.
- `shortcutFromEvent(event)` normalizes a keyboard event to an `aria-keyshortcuts` value such as `Shift+ArrowDown` or `Space`. It leaves Tab available for focus navigation and ignores composition and modifier-only events. Use the same helper in the shortcut editor and the application handler. `.shortcut-bindings` and `.shortcut-binding` lay out labeled capture fields with clear buttons.
- Use an empty `<kbd class="shortcut-hint" aria-hidden="true" data-key="u"></kbd>` to show a visual shortcut without adding it to the action label. Set the action's `aria-keyshortcuts` to its actual binding. Put action groups in `.shortcut-actions` to show compact hints on desktop. Use `.notice-link` for a button that opens a notification's destination. Update both attributes when the binding changes and hide the hint when it is cleared.
- Add `.period-choice` to a chart-period button in `.dashboard-tabs` and set `aria-busy="true"` while its data loads. Keep `aria-pressed` on the period the chart currently displays.
- `captureViewScroll(root, {selector, key, inset})` captures the window scroll position relative to visible, stable rows under `root`. `key(element)` returns a unique selector for each row, and `inset` is the height covered by sticky controls. After rendering the route, call `restoreViewScroll(root, position, inset)` to return to the same row or use the saved window offset if the row is gone. Keep route identities and saved positions in the service.

## Development

Run `python3 -m http.server 8000` from the repository root and open `/examples/dashboard.html` to inspect the example. For browser tests use `npm ci`, `npx playwright install chromium`, and `npm test`. You can set `UI_TEST_CHROMIUM` to use an existing Chromium executable. The tests cover appearance persistence, font loading, mobile navigation, dialog cancellation and progress semantics.

Palette references include [Ethan Schoonover’s Solarized](https://github.com/altercation/vim-colors-solarized) for the dark palette, [Tokyo Night](https://github.com/folke/tokyonight.nvim), [Everforest](https://github.com/sainnhe/everforest), [Rosé Pine](https://rosepinetheme.com/), Omarchy’s Solitude, Hackerman and Ethereal palettes, and [Berg](https://github.com/jx22/berg). The JetBrainsMono Nerd Font and IBM Plex builds are bundled with their license notices in `assets/`. Bloomberg Prop Unicode N is a local-only font preference with IBM Plex Sans as the fallback.

### Workbench

Add `class="workbench"` to the root element for a compact dashboard with IBM Plex Mono controls, IBM Plex Sans headings and reading text, and bottom navigation on phones. Pass `defaultTheme: "hackerman"` to `mountAppearance` to set a first-visit palette. Existing palette choices win. Omit the reading font selector when using fixed typography.

Pass a separate labeled `layoutSelect` to offer **Standard** and **Console**. Console sets `data-dashboard-layout="console"` on the root and uses the active palette for compact monospace rows, inverse selections, column headers and segmented progress meters. The htop-inspired **Terminal** palette (`terminal`) pairs a blue-black background with a lime header and cyan selection. Switching layout preserves the palette, and switching palette preserves the layout. Standard is the first-visit layout. Both choices use the service’s storage prefix. Console uses a single type size. Measure horizontal offsets in `ch`, vertical steps in `var(--console-line)`, and interactive rows in `var(--console-control)` (one line on desktop, two on phones). Allow labels to wrap across whole lines. Keep application-specific rules scoped to the Console attribute.

Console paints the entire heading row across its column. Put actions and status text inside the row. Use `.page-heading` for the page title, `.panel-heading` or `.section-heading` for sections, and an `h4` in a panel heading or `.panel-stat-section` for subsections. Use `thead th` in `.desk-grid` or `.table-scroll` for column headers. Custom rows can opt in with `.console-section` or `.console-subsection`. The four fills come from `--console-page`, `--console-section`, `--console-subsection`, and `--console-table`. Keep prose headings inside the document body.

For an inline logo or icon beside text, use `.dashboard-inline-icon` and a gap of `1ch` in Console. The icon reserves two character cells. Icon-and-label buttons already apply this rule.

Use `.desk-split` with `.desk-list`, a labeled `.desk-grip` and `.desk-reader` as siblings. Call `DardaUI.bindSplitPane(container, handle, storageKey)` once. Drag or press the arrow keys to adjust the list width. Double click resets it. On phones the panes stack and the application can choose which pane to display. The example includes the minimum markup. Use `.desk-tabs` for a view switch, `.desk-grid` around data tables and `.desk-command` for a searchable command dialog.

For bulk selection, put a labeled native checkbox in `.reader-selection` immediately above the items in the active list or feed. Apply `.reader-checkbox` to that checkbox and to the individual item checkboxes. Show the mixed state with `indeterminate`, label the scope accurately, and show batch actions once items are selected. Selection is available directly from the items and their checkbox row.

Use a single button at the end of the reader toolbar and call `DardaUI.setReaderFullscreen(button, full)` to update its icon, accessible name and Enter or Esc hint. Keep the button mounted in both layouts. The host controls the layout and handles the shortcuts.

Place a `.desk-undo` group in the reader's `.desk-bar`. Its first button undoes the latest action. Its second displays the count and opens history. Keep both buttons mounted and disabled at zero. Give each an accessible name since narrow layouts show only the glyph and count. For `.desk-undo-history`, use a div per action with a text container, optional `small` details and a button. The host handles timing and actions.

Use `data-seen="true"` on a `.desk-row` to give a previously opened title regular weight.

Call `DardaUI.bindTableSort(table, options)` on a populated table with one header row and body. Plain text column headers cycle through descending, ascending and the original order. Headers containing controls are left alone. The function returns a reset callback. Set `multiple: true` for Shift-click sorting. Save the `[name, direction]` pairs from `onChange(order)` and pass them back as `order` on refresh. The default comparison uses `data-sort-value`, a timestamp or the cell text. Use `value(row, name, index)` for numeric and domain-specific keys. Pass `rows` and `render(sorted)` to order a full dataset before paging.

Sortable tables align values, status badges and leading text buttons with the header labels. Use `.table-cell-actions` on a cell with several buttons and `.table-compact-column` on the `col` for a narrow count or status column.

Wrap a `.dashboard-tabs[role=tablist]` and its refresh action in `.section-navigation` for sticky navigation. Call `DardaUI.bindTabVisibility(tabList)` once to keep the selected tab in view on resize. Call the returned function after changing `aria-selected`. An optional `.muted` timestamp hides on narrow screens. Set `data-stale="true"` on it to show a warning at every width.

Place `.section-controls` inside `.section-tools` with a `.section-filter` group and optional `.section-actions`. Keep result counts in a following `.section-summary`.

For a `.tree-table`, call `DardaUI.renderTableTree(tbody, rows, {path, matches, render})` from the sort renderer. Supply complete rows with unique slash-separated paths including their parents. The `path(row)` accessor returns the full path. An optional `matches` set selects visible rows and keeps their ancestors as context. The callback `render(tr, label, row, leaf)` fills the first cell's label and adds the remaining cells. Sorting orders siblings within each branch.
