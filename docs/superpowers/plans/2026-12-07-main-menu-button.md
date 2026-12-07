# "Use as my main menu" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One click on a menu card makes visitors see that Ashbi menu wherever the theme draws its main menu, with Preview and Undo, without editing the theme.

**Architecture:** A new `ABMM_Main_Menu` class stores one option (`abmm_main_menu`) and swaps the theme's main menu at page time: `pre_wp_nav_menu` + `has_nav_menu` on classic themes, `render_block_data`/`render_block` inside header template parts on block themes. The admin gets two AJAX actions, a card button/badge, a setup-guide action and a problem notice. The swapped menu sits in a widened `.abmm-main-menu-slot` without its bar logo.

**Tech Stack:** WordPress 6.6+ PHP 8.2 plugin, jQuery/vanilla admin JS, stub-based PHP tests (`npm run test:php`), JSDOM tests (`npm test`), wp-env database tests (`wp eval-file`), Playwright e2e (browsers + compat jobs).

**Spec:** `docs/superpowers/specs/2026-12-07-main-menu-button-design.md`

## Global Constraints

- WordPress 6.6+, PHP 8.2+, multisite with each site separate.
- Prefix `abmm`, text domain `ashbi-mega-menu`.
- Capability `manage_options`; nonce `abmm_admin` (field `nonce`) on every AJAX action, as the other `abmm_*` actions.
- No remote calls. Strict Plugin Check clean. All output escaped.
- Never edit theme files, template parts, `nav_menu_locations` or WordPress menus.
- Visitors never lose navigation: any failure falls back to the theme's menu.
- Logged-out visitors never see a preview. A preview sends `nocache_headers()`.
- Switching or undoing calls `ABMM_Cache::instance()->mark_changed()`.
- No version bump; changelog lines go under "Unreleased" in `CHANGELOG.md`.
- Copy (exact): button "Use as my main menu"; link "Preview on my site"; badge "Main menu"; button "Undo"; help "Visitors see this menu in place of %s. Your theme's menu comes back if you undo."; readiness error prefix "Fix the checklist first: "; notice "Your main menu isn't showing: %s. Your theme's menu is showing instead." with buttons "Use another menu" and "Clear"; promise addition "If you used “Use as my main menu”, press Undo."; labels "the Navigation block in your Header" and "your theme's “%s” menu".

## Review Focus

1. **A theme that calls `wp_nav_menu()` for the location more than once per page** (desktop + mobile copy, as some classic themes do): visitors should see one working Ashbi menu, not two. Task 2 test: two `wp_nav_menu` calls for the location → the second returns the theme's own output (`null` from the filter).
2. **A header template part containing two Navigation blocks** (main + secondary links): only the first is replaced. Task 2 test.
3. **The chosen menu renders empty after the menu render filter returns an empty value** (conditional visibility): the theme's menu must show. Task 2 test.
4. **A stale preview link opened after logout, or shared with a client:** shows the normal site, no swap, no error. Task 3 test + e2e.
5. **Theme switched after setting:** the swap stops silently, the notice names "your theme changed", and switching back resumes it. Task 1 status test + Task 4 notice test.

---

### Task 1: Where the main menu is, and stored state

**Files:**
- Create: `includes/class-abmm-main-menu.php`
- Modify: `ashbi-mega-menu.php` (require after `class-abmm-frontend.php`; `ABMM_Main_Menu::instance()` in `abmm_init()`), `uninstall.php` (add `'abmm_main_menu'` to `$abmm_option_keys`)
- Test: `tests/main-menu.php` (new; add `&& php tests/main-menu.php` to `test:php` in `package.json`), `tests/uninstall-cleanup.php`

**Interfaces:**
- Produces:
  - `ABMM_Main_Menu::OPTION = 'abmm_main_menu'`, `ABMM_Main_Menu::CLASSIC_LOCATIONS = array( 'primary', 'main', 'header', 'menu-1', 'main-menu', 'primary-menu' )`
  - `ABMM_Main_Menu::instance(): self`
  - `target(): array{type:string, location:string, label:string}` (`type` is `'classic'|'block'|''`), filtered by `abmm_main_menu_target`
  - `stored(): array{menu_id:string, type:string, location:string, set_at:int, set_by:int}|null`
  - `status(): array{set:bool, active:bool, menu_id:string, reason:string, target:array}` — `reason` is `''` (active or unset), `'missing'` (menu archived/deleted), `'theme'` (saved type/location no longer equal to `target()`)
  - `save( string $menu_id, int $user_id ): void` (`update_option( OPTION, …, false )`, `set_at` = `time()`), `clear(): void`
  - `is_header_part( string $slug ): bool` (block themes; cached per request)

- [ ] **Step 1: Write the failing tests** in `tests/main-menu.php`. Start with `require __DIR__ . '/menu-save-cache.php'` inside `ob_start()/ob_end_clean()` (as `readiness-checks.php`), then add stubs controlled by globals: `wp_is_block_theme`, `get_registered_nav_menus`, `get_stylesheet`, `get_block_template`, `get_block_templates`, `parse_blocks` (return a fixed tree), `apply_filters` (pass-through unless a test sets `$GLOBALS['abmm_test_filters'][$hook]`), `time`-free assertions. Assertions:

```php
// Classic pick order.
$GLOBALS['abmm_test_block_theme'] = false;
$GLOBALS['abmm_test_locations']   = array( 'footer' => 'Footer', 'menu-1' => 'Primary', 'main' => 'Main' );
check( array( 'type' => 'classic', 'location' => 'main', 'label' => "your theme's “Main” menu" ) === ABMM_Main_Menu::instance()->target(), 'Classic: main beats menu-1 by pick order' );
$GLOBALS['abmm_test_locations'] = array( 'footer' => 'Footer', 'social' => 'Social' );
check( '' === ABMM_Main_Menu::instance()->target()['type'], 'Classic: no known location, no target (never the footer)' );
// Block: header part with a nested core/navigation.
$GLOBALS['abmm_test_block_theme'] = true; // get_block_template returns a part with area 'header' whose parsed content nests core/navigation in a core/group.
check( array( 'type' => 'block', 'location' => 'header', 'label' => 'the Navigation block in your Header' ) === ABMM_Main_Menu::instance()->target(), 'Block: nested navigation in the header part' );
// Block: header part without navigation.
check( '' === ABMM_Main_Menu::instance()->target()['type'], 'Block: no navigation, no target' );
// is_header_part: slug 'header-large-title' whose stored part has area 'header' → true; 'footer' → false.
// Filter can override.
// status(): unset → set=false; saved for menu 'm1' (exists in test DB) with matching target → active, reason ''; menu archived → reason 'missing'; target type changed → reason 'theme'; target back → active again.
```

Plus in `tests/uninstall-cleanup.php`: `abmm_main_menu` is among the options removed in the `single` and `multisite` cases (follow how that file checks other keys).

- [ ] **Step 2: Run** `npm run test:php` — Expected: FAIL (`Class "ABMM_Main_Menu" not found`).
- [ ] **Step 3: Implement** the Interfaces above. Elementor Pro header (spec): when `class_exists( '\ElementorPro\Modules\ThemeBuilder\Module' )` and its conditions manager returns documents for location `header`, `target()` returns `type ''`. Wrap that lookup in `method_exists` checks; any exception → ignore.
- [ ] **Step 4: Run** `npm run test:php` — Expected: PASS, every script.
- [ ] **Step 5: Commit** `feat(main-menu): find the theme's main menu and store the choice`.

### Task 2: The swap on the site, and the widened slot

**Files:**
- Modify: `includes/class-abmm-main-menu.php`, `includes/class-abmm-frontend.php` (`render()` arg `slot`), `assets/css/frontend.css` (`.abmm-main-menu-slot`)
- Create: `assets/css/main-menu-themes.css`
- Test: `tests/main-menu.php`, `tests/wordpress-main-menu.php` (new; add to both `wp eval-file` smoke lists in `.github/workflows/validate.yml`, the validate and minimum-wordpress jobs)

**Interfaces:**
- Consumes: Task 1 `status()`, `stored()`, `is_header_part()`.
- Produces:
  - `menu_html( string $menu_id ): string` — `ABMM_Frontend::instance()->render( $menu_id, array( 'context' => <'page' when abmm_contextual_navigation_enabled(), else ''>, 'slot' => true ) )` wrapped in `<div class="abmm-main-menu-slot">…</div>`; `''` when render gives `''`
  - `swap_menu_id(): string` — the preview menu (Task 3) if any, else `status()['menu_id']` when active, else `''`; always `''` when `is_admin()`, `wp_is_json_request()`, `defined('REST_REQUEST')` or `is_feed()`
  - Hooks registered in the constructor: `pre_wp_nav_menu` (20) → `filter_nav_menu( $output, $args )`; `has_nav_menu` → `filter_has_nav_menu( $has, $location )`; `render_block_data` → `enter_block( $parsed )`; `render_block` → `filter_block( $content, $block )`; `wp_enqueue_scripts` → `enqueue_theme_css()`
  - `ABMM_Frontend::render()` arg `slot` (bool): omit the `render_brand( $brand, 'bar' )` output only.

- [ ] **Step 1: Write failing tests** in `tests/main-menu.php` (stubbed `ABMM_Frontend` render via a test subclass or `abmm_test_render` global):
  - `filter_nav_menu( null, (object) array( 'theme_location' => 'main' ) )` returns a string containing `abmm-main-menu-slot` when active; returns `null` for location `footer`.
  - **Review Focus 1:** a second call for `main` in the same request returns `null`.
  - **Review Focus 3:** render returns `''` → `filter_nav_menu` returns `null`, and `filter_has_nav_menu( false, 'main' )` returns `false`.
  - `filter_has_nav_menu( false, 'main' )` → `true` while active; `false` for other locations or when `reason` is `'missing'`.
  - Block: `enter_block` for `core/template-part` `{slug:'header'}`, then `filter_block( '<nav class="wp-block-navigation">x</nav>', array( 'blockName' => 'core/navigation' ) )` returns slot HTML; **Review Focus 2:** a second navigation in the same part returns its content unchanged; navigation outside any header part unchanged; after `filter_block` for the template-part closes it, depth is 0.
  - Swap is off when `is_admin()` stub returns true.
  - In `tests/preview-markup.php` (or a new block in `main-menu.php`): rendering with `'slot' => true` has no `abmm-brand` inside `.abmm-nav__bar` but keeps the drawer brand.
- [ ] **Step 2: Write failing** `tests/wordpress-main-menu.php` (wp-env, default Twenty Twenty-Five): create a ready menu via `ABMM_Data`; `target()['type'] === 'block'`; with `save()`, `do_blocks( '<!-- wp:template-part {"slug":"header","theme":"twentytwentyfive"} /-->' )` contains `abmm-main-menu-slot` and not `wp-block-navigation__container`; same for slug `header-large-title`; after `clear()` it contains `wp-block-navigation`. Classic half: `register_nav_menus( array( 'primary' => 'Primary' ) )`, switch the target via the `abmm_main_menu_target` filter to classic/primary, `has_nav_menu( 'primary' )` is true, `wp_nav_menu( array( 'theme_location' => 'primary', 'echo' => false ) )` contains `abmm-nav`. Clean up the menu and option at the end. Print `Main menu: passed.` Also add to `tests/wordpress-multisite.php`: setting the main menu on site 1 leaves site 2's `abmm_main_menu` unset.
- [ ] **Step 3: Run** `npm run test:php` — Expected: FAIL on the new checks. (The wp-env script fails in CI on the draft PR; see Task 6.)
- [ ] **Step 4: Implement.** Depth tracking: `enter_block` increments a counter and pushes a "replaced" flag when the block is `core/template-part` and `is_header_part( slug )`; `filter_block` for `core/template-part` pops when depth > 0. CSS: `.abmm-main-menu-slot{flex:1 1 auto;min-width:0;width:100%}`; in `main-menu-themes.css`: `.wp-block-template-part .abmm-main-menu-slot` parent group gets `flex:1 1 auto` via `:has(> .abmm-main-menu-slot)`; Twenty Twenty-One `.primary-navigation:has(.abmm-main-menu-slot){flex:1 1 auto}` and hide `.primary-navigation > .menu-button-container`. `enqueue_theme_css()` enqueues `main-menu-themes.css` (handle `abmm-main-menu-themes`, version `ABMM_VERSION`) only when `swap_menu_id()` is not `''`.
- [ ] **Step 5: Run** `npm run test:php && npm test` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(main-menu): swap the theme's main menu at page time`.

### Task 3: Preview link

**Files:** Modify `includes/class-abmm-main-menu.php`. Test: `tests/main-menu.php`.

**Interfaces:**
- Produces: `preview_url( string $menu_id ): string` = `add_query_arg( array( 'abmm_preview_main' => $menu_id, '_abmmnonce' => wp_create_nonce( 'abmm_preview_main_' . $menu_id ) ), home_url( '/' ) )`; `preview_menu_id(): string` — the GET value only when `is_user_logged_in()`, `current_user_can( 'manage_options' )`, `wp_verify_nonce( _abmmnonce, 'abmm_preview_main_' . id )`, and the menu exists; else `''`. `template_redirect` → `send_preview_headers()` calls `nocache_headers()` when `preview_menu_id()` is not `''`.

- [ ] **Step 1: Failing tests:** valid → id; logged out → `''`; wrong nonce → `''`; no capability → `''`; archived menu → `''`; preview overrides an unset option (swap active for that request only); **Review Focus 4** logged-out with a valid-looking URL → `swap_menu_id()` is `''` and no notice/exception.
- [ ] **Step 2: Run** `npm run test:php` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:php` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(main-menu): admin-only preview link`.

### Task 4: Admin actions and screens

**Files:**
- Modify: `includes/class-abmm-admin.php` (AJAX handlers, `setup_guide_state()` place step, localized data), `admin/views/list.php` (card controls, badge, guide primary action, promise sentence, problem notice), `assets/js/admin.js` (wiring), `assets/css/admin.css`
- Test: `tests/main-menu.php` (handler logic), `tests/main-menu-ui.test.js` (new, JSDOM; add to `npm test`)

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `ABMM_Main_Menu::set_from_request( string $menu_id, int $user_id ): array|WP_Error` — errors: `abmm_main_menu_missing` (menu not found / archived), `abmm_main_menu_no_target`, `abmm_main_menu_not_ready` with message `'Fix the checklist first: ' . <first issue message>`; on success saves and calls `ABMM_Cache::instance()->mark_changed()` (when the class exists), returns `state()`.
  - `ABMM_Main_Menu::state(): array{menu_id:string, active:bool, reason:string, reason_text:string, target_label:string}`; `reason_text` for `'missing'` = "the menu was archived or deleted", for `'theme'` = "your theme changed".
  - `ABMM_Admin::ajax_set_main_menu()` / `ajax_unset_main_menu()` on `wp_ajax_abmm_set_main_menu` / `wp_ajax_abmm_unset_main_menu`: `check_ajax_referer( 'abmm_admin', 'nonce' )`, `$this->verify_ajax()`, then `wp_send_json_success( state )` or `wp_send_json_error( array( 'message' => … ), 400 )`. Unset calls `clear()` + `mark_changed()`.
  - `abmmAdmin.mainMenu = { state, strings }` for the JS.
  - Card markup: `[data-abmm-main-menu-set="<id>"]` button, `a.abmm-main-menu-preview` link, `.abmm-status--main` badge, `[data-abmm-main-menu-undo]` button, `.abmm-main-menu-notice` with `[data-abmm-main-menu-clear]`.

- [ ] **Step 1: Failing PHP tests:** `set_from_request` for an archived id → `abmm_main_menu_missing`; with no target → `abmm_main_menu_no_target`; with a menu that has an issue → message starts with "Fix the checklist first: "; ready → option saved with `menu_id`, `set_by`; setting a second menu replaces the first; `mark_changed` called (spy via a test `ABMM_Cache` stub if the real one isn't loaded); `setup_guide_state()` reports `place` true while the main menu is active, `verify` still false.
- [ ] **Step 2: Failing JS test** `tests/main-menu-ui.test.js`, following `archive-interactions.test.js` (JSDOM + real jQuery + stubbed `fetch`): clicking "Use as my main menu" POSTs `action=abmm_set_main_menu`, `menu_id`, `nonce`; on success the card shows the "Main menu" badge and "Undo" and other cards' badges go away; an error response shows its message in the card's live region and changes nothing; "Undo" POSTs `abmm_unset_main_menu` and restores the button; strings are inserted as text (an HTML title stays inert). Also assert `list.php` contains the promise sentence and `class-abmm-admin.php` registers both AJAX hooks.
- [ ] **Step 3: Run** `npm run test:php && npm test` — Expected: FAIL.
- [ ] **Step 4: Implement.** Show card controls only when `target()['type'] !== ''` and the menu is ready (otherwise show nothing new). The "Placed" status counts the main menu. Setup guide "Place it on your site": when a target exists, primary action is the set button for the guide's `menu_id`, secondary the existing "Get the block, widget or shortcode" link. Problem notice at the top of the list when `status()['set'] && ! active`: "Use another menu" scrolls to the cards; "Clear" calls unset.
- [ ] **Step 5: Run** `npm run test:php && npm test` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(main-menu): button, badge, undo and notice in the menu list`.

### Task 5: Browser tests and docs

**Files:**
- Create: `tests/e2e/main-menu.spec.js`
- Modify: `.github/workflows/validate.yml` (compat `classic` matrix `specs:` add `tests/e2e/main-menu.spec.js`), `readme.txt` (feature bullet + FAQ "How do I replace my theme's menu?"), `docs/getting-started.md` (button first), `CHANGELOG.md` ("Unreleased" line)

- [ ] **Step 1: Write** `main-menu.spec.js`. Default project (Twenty Twenty-Five, seeded menu): admin opens the Mega Menu list, clicks "Use as my main menu" on the seeded menu; a logged-out visitor on `/` at 1280×800 sees exactly one `header .abmm-nav`, zero `header .wp-block-navigation`, no `.abmm-force-mobile`, one logo in the header (no `.abmm-nav__bar .abmm-brand`), and a mega trigger opens its panel; at 390×844 one visible menu button opens the drawer. Preview: the card's preview link shows the Ashbi menu to the admin; the same URL in a logged-out context shows `.wp-block-navigation`. Undo → visitor sees `.wp-block-navigation` again. When `ABMM_E2E_SETUP === 'classic'` (Twenty Twenty-One): same checks with `.primary-navigation`, plus at phone width exactly one visible menu button. Skip in the other compat setups. Always undo in `afterAll` so other specs see the theme's menu.
- [ ] **Step 2: Docs.** readme FAQ answer: press "Use as my main menu" on the menu's card; preview first; press Undo to bring the theme's menu back; page-builder headers still use the block, widget or shortcode. Keep `readme.txt` tests (if any) green.
- [ ] **Step 3: Run** `npm test && npm run test:php` locally — Expected: PASS (Playwright runs in CI).
- [ ] **Step 4: Commit** `test(main-menu): browser journeys; docs`.

### Task 6: CI red, then green

- [ ] **Step 1 (done early, right after Task 1 Step 2):** commit the failing `tests/main-menu.php` and `package.json` change alone, push, and open a **draft PR**, so CI shows `validate` red. Record the red run URL in the ledger. Then continue with Task 1 Step 3.
- [ ] **Step 2:** After Task 5, push; watch the run for the head SHA (`gh run list --commit <sha>`). Expected: all jobs green (`validate`, `minimum-wordpress`, `multisite-uninstall`, `browsers`, `compat`).
- [ ] **Step 3:** Fix any red job with a failing-first test; push; repeat until green.
