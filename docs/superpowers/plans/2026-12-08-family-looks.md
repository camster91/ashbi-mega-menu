# Family Looks (Mega Menu) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mega Menu offers the four family looks (Minimal, Editorial, Bold, Glass) in light/dark/auto with a cobalt default accent, built on the shared kit, while existing menus render exactly as before.

**Architecture:** Four new per-menu settings (`look`, `theme`, `look_accent`, `look_colors`) live beside the untouched older-style fields. When `look` is set, the renderer wraps the menu in the kit wrapper, skips the per-menu colour tokens and lets `assets/css/looks.css` map kit tokens onto Mega Menu's `--abmm-*` tokens; only `look_colors` and `look_accent` are printed inline. Placements (shortcode, block, Elementor) may override look/theme. The Design tab gets Look/Theme/Accent at the top and the old presets under "Older styles".

**Tech Stack:** PHP 8.2 / WordPress 6.6+, vanilla JS + jQuery admin, block.json block, Elementor widget, stub-PHP tests, JSDOM tests, wp-env smoke (`wp eval-file`), Playwright + axe-core.

**Spec:** `docs/superpowers/specs/2026-12-08-family-looks-design.md`

## Global Constraints

- Existing menus (no `look` key, or `look = ''`) render byte-identical markup and inline tokens to 1.4.0.
- New menus: `look = minimal`, `theme = light`, `look_accent = #2457ff`.
- Look values: `minimal | editorial | bold | glass`; theme values: `light | dark | auto` (default `light`).
- Looks change shape and depth only, never fonts; every selector in `:where()`.
- Dark theme darkens the whole menu, bar included: bar `#111114`, bar text `#e8e8ed`, panel `#16161a`, sidebar `#1e1e24`, active `#2a2a32`, panel text `#f2f2f5`, muted `#a0a0ab`. Bold's bar stays accent-filled.
- Light panels are opaque `#ffffff`; only Glass is translucent (solid under `prefers-reduced-transparency` and forced colours).
- Radius: Minimal 12px, Editorial 0, Bold 18px, Glass 18px. Editorial panel: 2px accent top rule.
- Accent-ink (text on accent) chosen for contrast (black or white), never stored.
- WCAG AA contrast for every look × theme on bar, panel, active item and CTA.
- Classic (`render_mode = emm-classic`) menus never get family looks.
- Kit stays at 1.0.0 and is not edited.
- PHP 8.2 / WP 6.6 minimum; text domain `ashbi-mega-menu`; no version bump in this branch (CHANGELOG "Unreleased" only).
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Ruling (pre-flight): kit prefix is `abmmk`, not `abmm`.** The kit's part classes `.abmm-card`, `.abmm-muted` and `.abmm-button` already exist in Mega Menu's markup (10, 26 and 1 uses), so a kit built with prefix `abmm` would restyle existing menus. Building with `abmmk` gives `.abmmk-ui`, `data-abmmk-look`, `data-abmmk-theme`, `--abmmk-*`; `looks.css` maps `--abmmk-*` onto `--abmm-*`. Cost if wrong: one extra prefix to learn.

## Review Focus

1. A menu saved before this change and opened/saved again in the Design tab without touching the look must stay `look = ''` and render identically (Task 4 test).
2. A family-look menu with the menu's old `accent` very light (e.g. `#ffd400`) on Bold: accent-ink must switch to black (Task 2 + Task 5 test).
3. A shortcode/block `look="glass"` on an older-style menu must not print the older preset's colour tokens (Task 3 test).
4. A family-look menu duplicated, exported and re-imported keeps `look`, `theme`, `look_accent`, `look_colors` (Task 1 test).
5. Theme `auto` with a dark logo: only one logo visible in each colour scheme (Task 2 + Task 5 test).

---

### Task 1: Look settings in the data model

**Files:**
- Modify: `includes/class-abmm-data.php` (default_settings ~765, new_menu_settings ~801, sanitize_menu 1205, duplicate_menu_data 1130, import_from_nav_menu 1865, import_from_navigation_post 1904)
- Modify: `includes/class-abmm-emm-migration.php` (imported settings get `look = ''`)
- Create: `tests/family-looks.php` (stub harness modelled on `tests/style-settings.php`)
- Modify: `tests/import-roundtrip.php`, `package.json` (`test:php` gains `php tests/family-looks.php`)

**Interfaces:**
- Produces: `ABMM_Data::LOOKS = array( 'minimal', 'editorial', 'bold', 'glass' )`, `ABMM_Data::THEMES = array( 'light', 'dark', 'auto' )`, `ABMM_Data::FAMILY_ACCENT = '#2457ff'`.
- Produces: settings keys `look` (string, `''` default), `theme` (string, `'light'`), `look_accent` (string hex or `''`), `look_colors` (array<string,string>).
- Produces: `ABMM_Data::look_color_keys(): array` — the colour keys of `default_settings()` except `accent` (sidebar_bg, active_bg, panel_bg, header_bg, text_color, nav_link_color, nav_hover_color, muted_color, border_color, cta_text, icon_color, icon_hover_color, icon_active_color, icon_background, icon_border_color).
- Produces: `ABMM_Data::resolve_look( array $settings, array $overrides = array() ): array` returning `array( 'look' => string, 'theme' => string, 'accent' => string )`. Overrides keys `look`/`theme` (empty = use menu). `render_mode === 'emm-classic'` always returns look `''`. Accent = `look_accent`, else `accent`, else `FAMILY_ACCENT`.

- [ ] **Step 1: Write the failing tests** in `tests/family-looks.php`:
  - existing menu without the keys sanitises to `look ''`, `theme 'light'`, `look_accent ''`, `look_colors []`, and every older field unchanged.
  - `new_menu_settings()` has `look 'minimal'`, `theme 'light'`, `look_accent '#2457ff'`.
  - sanitize: `look 'neon'` → `''`; `theme 'sepia'` → `'light'`; `look_colors` drops unknown keys, `accent`, and invalid hex (`array('panel_bg'=>'#fff','accent'=>'#000','bogus'=>'#111','text_color'=>'red')` → `array('panel_bg'=>'#fff')`).
  - switching: a menu with `preset 'soft'` and Soft colours, saved with `look 'bold'`, `look_accent '#e11d48'`, `look_colors array('panel_bg'=>'#fafafa')`, keeps `preset 'soft'` and every Soft colour field; setting `look ''` again gives back the original settings exactly.
  - `resolve_look`: override wins; empty override uses menu; classic render_mode gives `''`; accent fallback chain `look_accent` → `accent` → `#2457ff`.
  - duplicate keeps all four keys.
  - nav-menu and navigation-post imports produce `look ''`.
- [ ] Add to `tests/import-roundtrip.php`: a menu with `look 'glass'`, `theme 'auto'`, `look_accent '#123456'`, `look_colors array('header_bg'=>'#000000')` round-trips export → import unchanged; a payload missing the keys imports as `look ''`.
- [ ] **Step 2:** `php tests/family-looks.php && php tests/import-roundtrip.php` → Expected: FAIL (undefined constant/keys).
- [ ] **Step 3:** Implement the constants, defaults, sanitising, `look_color_keys()`, `resolve_look()`; `new_menu_settings()` merges the family defaults; EMM migration sets `look ''` explicitly.
- [ ] **Step 4:** `npm run test:php` → Expected: all pass.
- [ ] **Step 5:** Commit `Family looks: settings, sanitising, imports`.

### Task 2: Kit, looks.css and the renderer

**Files:**
- Create: `assets/ashbi-ui/` via `node kit/build.js --prefix abmmk --out assets/ashbi-ui` (front.css only is enqueued; keep VERSION file)
- Create: `assets/css/looks.css`
- Modify: `includes/class-abmm-frontend.php` (render ~257, classes ~385, brand dark logo ~379, css_vars 848, register/enqueue ~200–247)
- Modify: packaging allowlist (`scripts/` package step) so `assets/ashbi-ui/front.css` and `assets/css/looks.css` ship
- Test: `tests/family-looks.php` (render section), `tests/preview-markup.php` (older-style snapshot), `tests/wordpress-family-looks.php` (new wp-env smoke; add to both smoke lists in `.github/workflows/validate.yml`)

**Interfaces:**
- Consumes: `ABMM_Data::resolve_look()`, `look_color_keys()`.
- Produces: `ABMM_Frontend::render( $menu_id, $args )` accepts `$args['look']` and `$args['theme']` (sanitised against LOOKS/THEMES; anything else = use menu).
- Produces markup on the outer `abmm-header` element for a family look: classes `abmmk-ui abmm-family`, attributes `data-abmmk-look="<look>" data-abmmk-theme="<theme>"`.
- Produces: `ABMM_Frontend::accent_ink( string $hex ): string` → `'#000000'` or `'#ffffff'` by WCAG relative luminance (pick the higher contrast).
- Produces styles `abmm-kit` (assets/ashbi-ui/front.css) and `abmm-looks` (assets/css/looks.css, depends on `abmm-frontend` and `abmm-kit`).

- [ ] **Step 1: Write the failing tests:**
  - older-style snapshot: for the Clean, Dark, Editorial and Glass presets, `render()` output equals the output captured from `main` before this task (save fixtures under `tests/fixtures/family-looks/older-*.html` from a run on the current code, then assert equality).
  - family look: `look 'bold'`, `theme 'dark'` renders `data-abmmk-look="bold"` and `data-abmmk-theme="dark"`, prints `--abmm-accent:` from `look_accent`, prints `--abmm-accent-ink:#000000` for accent `#ffd400` and `#ffffff` for `#2457ff`, prints no `--abmm-sidebar-bg`/`--abmm-panel-bg`/`--abmm-header-bg` unless set in `look_colors`, and prints `--abmm-panel-bg:#fafafa` when `look_colors` has it.
  - layout settings (`--abmm-grid-cols`, `--abmm-panel-width`, `--abmm-sidebar-width`, `--abmm-z-index`, icon size) are still printed for family looks; `--abmm-radius` is not.
  - dark logo: theme `dark` with a dark logo shows only the dark logo; theme `auto` outputs both with classes `abmm-logo--light` / `abmm-logo--dark`; no dark logo → only the normal logo in every theme.
  - Classic render mode with `look 'glass'` renders no `abmmk-ui`.
  - wp-env smoke `tests/wordpress-family-looks.php`: rendering an older-style menu enqueues neither `abmm-kit` nor `abmm-looks`; rendering a family-look menu enqueues both.
- [ ] **Step 2:** `php tests/family-looks.php && php tests/preview-markup.php` → Expected: FAIL on the family-look assertions; the older-style snapshot passes (it was captured from current code).
- [ ] **Step 3:** Build the kit; implement the wrapper, token split in `css_vars()`, `accent_ink()`, logos, register both styles and enqueue them at render when the resolved look is non-empty (if the Elementor layout-shift test in Task 5 fails, move them to the head enqueue path alongside `abmm-frontend` and ledger a ruling).
- [ ] **Step 4:** Write `assets/css/looks.css`: map `--abmmk-*` to `--abmm-*`; light surfaces; dark surfaces per Global Constraints for `[data-abmmk-theme="dark"]` and for `auto` under `@media (prefers-color-scheme: dark)`; per-look bar/panel/sidebar rules from the spec table; Bold bar `background: var(--abmm-accent); color: var(--abmm-accent-ink)`; Glass reuses today's `abmm-look--glass` rules scoped to `[data-abmmk-look="glass"]` with its fallbacks; logo light/dark visibility; mobile drawer follows the panel surface.
- [ ] **Step 5:** `npm run test:php && npm test` → Expected: pass. Commit `Family looks: kit, looks.css, renderer`.

### Task 3: Placement overrides (shortcode, block, Elementor)

**Files:**
- Modify: `includes/class-abmm-shortcode.php` (atts `look`, `theme`)
- Modify: `src/blocks/mega-menu/block.json` + `build/blocks/mega-menu/block.json` (attributes `look`, `theme`, string, default `''`), block editor script (two SelectControls: "Use menu's setting", then the four looks / three themes), `includes/class-abmm-block.php` render_block passes them
- Modify: `includes/class-abmm-elementor-widget.php` (Style tab controls `abmm_look`, `abmm_theme`, default `''`)
- Test: `tests/family-looks.php` (placement section), `tests/main-menu.php` (swap uses menu's own setting)

**Interfaces:**
- Consumes: `render( $id, array( 'look' => ..., 'theme' => ... ) )` from Task 2.

- [ ] **Step 1: Failing tests:** `[ashbi_mega_menu id=X look="glass"]` on a Soft menu renders `data-abmmk-look="glass"` and no `--abmm-sidebar-bg`; `look="neon"` renders the menu's own setting; block attributes and the Elementor settings reach `render()` with the same result; the main-menu swap ignores nothing new (renders the menu's own look).
- [ ] **Step 2:** `php tests/family-looks.php` → FAIL.
- [ ] **Step 3:** Implement; rebuild block assets with `npm run build`.
- [ ] **Step 4:** `npm run test:php && npm test` → pass. Commit `Family looks: shortcode, block and Elementor overrides`.

### Task 4: Design tab

**Files:**
- Modify: `admin/views/builder.php` (~219–268: Look cards, Theme segmented control, Accent picker above; existing preset grid moved into a collapsible "Older styles" section)
- Modify: `assets/js/admin.js` (collect/apply settings ~1049, 1129; applyPreset 1225; preset click 3082), `assets/js/admin-advanced.js` (baselineFor 133, activeKeys 173)
- Modify: `assets/css/admin.css` (look cards, segmented control)
- Modify: `includes/class-abmm-admin.php` if the save handler whitelists keys
- Test: `tests/family-looks-ui.test.js` (new JSDOM, added to `npm test`), `tests/admin-advanced.test.js`

**Interfaces:**
- Consumes: settings keys from Task 1; preview via existing `abmm_preview_markup` AJAX.
- Produces DOM: `#abmm-look` (hidden input), `.abmm-look-card[data-look]` buttons with `aria-pressed`, `#abmm-theme` (radio group name `abmm-theme`), `#abmm-look-accent` (colour input), `.abmm-older-styles` (`<details>`), "Reset to look" links `[data-abmm-reset-look-color="<key>"]`.

Copy (exact): section titles "Look", "Theme", "Accent", "Older styles"; theme labels "Light", "Dark", "Auto"; older-style notice "Your menu uses an older style. Pick a look above to switch; you can switch back any time."; Classic notice "Family looks aren't available for menus in Classic mode."; link "Reset to look".

- [ ] **Step 1: Failing JSDOM tests:**
  - an older-style menu (`look ''`, `preset 'soft'`) loads with no look card pressed, "Older styles" open with Soft active, and the notice shown; saving without changes posts `look ''` and the same preset/colours.
  - pressing Bold sets `#abmm-look=bold`, presses that card, closes nothing else, sets `#abmm-look-accent` to the menu's `accent` if `look_accent` was empty, and hides the corner radius and shadow fields.
  - editing a colour field while a look is on writes `look_colors[key]`, leaves the older colour field's saved value unchanged and keeps `preset` as it was (does not switch to Custom); "Reset to look" removes the key.
  - picking an older preset card sets `look ''`.
  - Classic menu: look cards replaced by the Classic notice.
  - advanced counter: a family-look menu with no `look_colors` counts 0 changed settings.
- [ ] **Step 2:** `node tests/family-looks-ui.test.js && node tests/admin-advanced.test.js` → FAIL.
- [ ] **Step 3:** Implement view, JS and CSS; new strings translatable.
- [ ] **Step 4:** `npm test && npm run test:php` → pass. Commit `Family looks: Design tab`.

### Task 5: Browser tests, docs, POT

**Files:**
- Create: `tests/e2e/family-looks.spec.js` (browsers job on TT25; compat "classic" on TT21)
- Modify: `tests/e2e/seed.php` (a family-look menu "E2E family menu" and its page), `.github/workflows/validate.yml` (compat classic list includes the spec)
- Modify: `readme.txt`, `docs/style-your-menu.md`, `docs/getting-started.md`, `CHANGELOG.md` (Unreleased), `languages/ashbi-mega-menu.pot`

- [ ] **Step 1: Failing e2e:** for each look × theme (12), set via the shortcode on the seed page, at 1280×800 and 390×844: the menu opens, no page errors, axe `color-contrast` passes on bar, open panel, active item and CTA; Bold with `look_accent #ffd400` passes; theme `auto` under `colorScheme: 'dark'` shows the dark surface and only the dark logo; an older-style seed menu's header screenshot hash equals the 1.4.0 baseline captured in the same run from a plain checkout fixture (or, if that's not feasible, its computed styles of bar/panel equal the pre-change values recorded in the spec run — ledger the choice); Elementor layout-shift check from the compat job stays green.
- [ ] **Step 2:** push, watch CI → Expected: FAIL only on the new spec before Task 2–4 code (run the spec against the test commit).
- [ ] **Step 3:** docs: readme bullet + FAQ "How do I change my menu's look?"; style guide section for looks/themes/older styles; CHANGELOG Unreleased lines; regenerate POT (`npm run build:brand && npm run build:icons && npm run build && npm run package && npm run i18n`, then `git checkout` re-rendered PNGs).
- [ ] **Step 4:** full local suite (`npm run test:php && npm test`), push, CI all green on the final commit. Commit `Family looks: browser tests and docs`.

### Final

- Fresh whole-branch review on the most capable model (executing-plans), fix Critical/Important with tests, list Minor.
- Open PR to main; never merge without Cameron's "merge". Release 1.5.0 is a separate PR.
