# "Use as my main menu": one-click placement with undo

Status: approved by Cameron on 2026-12-07. He chose approach A ("Yes, go with A") and layout A ("A, widen the spot"). This is the last of the four plugins in the family-wide "elevate and simplify, easy setup first" work.

## Intent

Today, after building a menu, the owner has to place it by hand: a block in the Header, a widget, or a shortcode. The theme's own menu stays, so most sites end up with two menus until the owner finds and removes the old one. Market research named a one-click "Use as my site's main menu" button as the top pick. It cuts setup from 11 steps to 4.

## Goals

1. **The button.** A "Use as my main menu" button on each menu card in the Mega Menu list, and in the setup guide's "Place it on your site" step.
   - One click makes visitors see this menu wherever the theme draws its main menu.
   - It shows "Main menu" and an **Undo** button afterwards.
2. **Swap at page time (approach A).** The plugin stores which menu is the main menu and swaps it in when the page is drawn.
   - The theme's settings, menus and templates are never edited, so the plugin's existing promise ("your theme's menu and settings are never changed by this plugin") stays true.
   - Undo is instant and complete.
3. **Preview before switching.** A "Preview on my site" link shows the home page with the swap applied, for the logged-in admin only.
4. **Only offered where it will work.** The button shows only when the theme has a main menu spot the plugin can find. Otherwise the existing block/widget/shortcode steps show as they do today.

## Non-goals

- No editing of theme files, template parts, the Site Editor's saved header, `nav_menu_locations`, or WordPress menus.
- No takeover of headers built in page builders (Elementor theme builder and similar). Those keep the manual steps.
- No change to menus placed by block, widget or shortcode. They keep working alongside.
- No new look or style settings.
- No version bump or release. Changelog lines go under "Unreleased" in `CHANGELOG.md`.

## Anti-goals

- **Visitors must never lose navigation.** If the chosen menu is trashed, deleted, emptied, or can't render, the theme's own menu shows again automatically.
- **No two menus at once after switching**, on desktop or on a phone, on the default themes we test.
- **Logged-out visitors never see a preview.**

## Constraints

- WordPress 6.6+, PHP 8.2+, multisite (each site separate).
- Prefix `abmm`, text domain `ashbi-mega-menu`.
- Capability: `manage_options`, like every other Mega Menu admin action. Nonces on every action.
- No remote calls. Strict Plugin Check stays clean. All output escaped.
- Existing CI must stay green:
  - `validate` (build, JS and PHP tests, package, Plugin Check, smoke tests)
  - `minimum-wordpress`
  - `multisite-uninstall`
  - `browsers` (4 browsers, Twenty Twenty-Five block theme)
  - `compat` (classic: Twenty Twenty-One; Elementor; cache)
- Page caches: switching must clear the page cache the same way saving a menu does (`ABMM_Cache`).

## Approaches considered

- **A. Swap at page time (chosen).** Filter the theme's main menu as the page is built. Nothing is saved into the theme. Undo removes one option.
- **B. Edit the theme's header for them.** Rejected. It works on block themes only, it changes the saved header, undo needs a stored copy, and it breaks the plugin's promise.
- **C. Keep the manual steps and only improve the copy.** Rejected. It doesn't remove the "two menus" problem, which is the main friction.

## Design

### Where the main menu is (`ABMM_Main_Menu::target()`)

The method returns `array{type:'classic'|'block'|'', location:string, label:string}`.

- **Block theme** (`wp_is_block_theme()`):
  - The target is the first `core/navigation` block inside the **header** template part.
  - The header part is found with `get_block_template( get_stylesheet() . '//header', 'wp_template_part' )`, falling back to any template part whose area is `header`. Its content is parsed with `parse_blocks`, searching nested blocks.
  - If found: `type: 'block'`, `location: 'header'`, label "the Navigation block in your Header". Otherwise `type: ''`.
- **Classic theme:**
  - The target is a registered nav menu location, picked by the first match in `primary`, `main`, `header`, `menu-1`, `main-menu`, `primary-menu`. **No match means `type: ''`** (builder call: the old "first registered location" fallback could land in a footer).
  - Label: "your theme's “%s” menu" with the location's registered name.
  - No registered locations: `type: ''`.
- **Page-builder headers** (builder call): when Elementor Pro's theme builder has a header template in use, `target()` returns `''`, because the theme's location is never drawn. Detected only through Elementor Pro's own conditions manager when that class exists; otherwise ignored.
- A filter `abmm_main_menu_target` lets a site or theme correct the result.
- **Header parts** (builder call): on block themes, every template part whose area is `header` is swapped, not only the one with slug `header`. The area is looked up from the stored template part by slug (`get_block_template( theme//slug, 'wp_template_part' )->area`), cached per request, because template-part blocks usually carry only `slug`. Twenty Twenty-Five's `header`, `header-large-title` and `vertical-header` are all covered.

### Stored state

- Option `abmm_main_menu`, not autoloaded. It holds:
  - `menu_id` (string)
  - `type` and `location` (the target when it was set)
  - `set_at` (UTC timestamp)
  - `set_by` (user ID)
- Per site on multisite.
- Removed on uninstall, the same as other `abmm_` options, following the existing data policy.

### Swapping (front end only; never in the admin, REST editor requests, or feeds)

The swap applies only when **all** of these are true:

- the option is set
- the saved `type` and `location` still match `target()` (a theme switch turns it off quietly)
- the menu exists, is not in the trash, and renders non-empty HTML

Otherwise the theme's own menu shows.

Builder calls on what happens after it's set:

- **Readiness is checked when setting, not on every page.** If the menu later gets a checklist issue, it keeps showing (as a placed block would); the menu card shows its checklist as usual.
- **Archived or deleted:** the swap stops at once (the menu no longer exists), and the problem notice shows. The option is **kept**, so restoring the menu from the archive brings it back as main menu with no extra click. "Clear" removes it.
- **Page context:** the swap renders with `context => 'page'` when contextual navigation is on, exactly like a placed block (`class-abmm-block.php:83`).

- **Classic:**
  - `pre_wp_nav_menu` (priority 20): when `$args->theme_location === location`, return the Ashbi menu HTML via `abmm_get_menu( $menu_id )`, or `null` to fall back. If the theme passed `echo => true`, honour it the same way `wp_nav_menu` would: the filter returns the HTML, and `wp_nav_menu` echoes it.
  - `has_nav_menu` filter: return `true` for that location while the swap is active, so themes that wrap their nav in `has_nav_menu()` still call `wp_nav_menu()`.
- **Block:**
  - `render_block_data` tracks entry into a `core/template-part` whose `slug` is `header` or whose `area` is `header`, using a depth counter.
  - `render_block` for `core/template-part` decrements the counter.
  - `render_block` for `core/navigation` while inside the header, and only for the first one per header, replaces the block's HTML with the Ashbi menu.
  - The replacement keeps the navigation block's wrapper alignment by putting the menu inside `<div class="abmm-main-menu-slot">`.
- The menu's CSS and JS are enqueued exactly as for a placed block. Use the existing render path, which already enqueues.

### Layout in the theme's header (Cameron chose A: "widen the spot")

- The swapped menu (classic and block alike) is wrapped in `<div class="abmm-main-menu-slot">`.
- The slot grows to fill the rest of the header row beside the theme's logo: `flex: 1 1 auto; min-width: 0`, with the parent flex item allowed to grow too (in `assets/css/main-menu-themes.css`: the block theme's navigation wrapper, and Twenty Twenty-One's `.primary-navigation`). So the desktop bar has room and the existing overflow check doesn't force the phone layout on a computer.
- The menu's own logo in the bar is left out when rendered in the slot (a render arg `slot => true`), because the theme's logo is already beside it. The logo inside the opened phone drawer stays.
- Success test: at 1280px on Twenty Twenty-Five and Twenty Twenty-One, the seeded menu shows its desktop bar (no `abmm-force-mobile`), and the header has exactly one logo.

### Theme phone buttons

Some classic themes draw their own menu button outside `wp_nav_menu`. While the swap is active, a small stylesheet `assets/css/main-menu-themes.css` hides the old toggle for known default themes. It is only enqueued then. Twenty Twenty-One: `.primary-navigation > .menu-button-container`. Further themes can be added later.

Block themes need nothing extra, because the Navigation block's overlay button is part of the block that gets replaced.

### Preview

- `home_url( '/' )` with `abmm_preview_main=<menu_id>` and a nonce `abmm_preview_main_<menu_id>`.
- It applies the swap for that request only.
- Requirements: `is_user_logged_in()`, `manage_options`, a valid nonce, and an existing menu. Anything else is ignored silently, with no swap and no error.
- The response sends `nocache_headers()`, so a page cache never stores the preview.

### Admin actions (AJAX, same pattern as `abmm_*` actions)

- **`wp_ajax_abmm_set_main_menu`** (`menu_id`, nonce):
  - Checks the user has `manage_options`, the menu exists and is not trashed, `target()` is not empty, and the menu's readiness has no issues. If readiness fails, it returns an error naming the first issue: "Fix the checklist first: …".
  - Saves the option, marks the setup guide's place step done (builder call: the separate "check it on your site" step stays open, with the Preview link, because only the owner can see whether a builder header hides the theme's menu), calls `ABMM_Cache::instance()->mark_changed()`, and returns the new state.
- **`wp_ajax_abmm_unset_main_menu`** (nonce): deletes the option, marks the cache changed, and returns the state.
- Setting a second menu as main replaces the first. There is only one main menu.

### Admin UI

- **Menu card:**
  - When `target()` isn't empty, a button "Use as my main menu" and a "Preview on my site" link.
  - On the current main menu, a "Main menu" status badge plus "Undo" (sets nothing as main), with the help text "Visitors see this menu in place of %s. Your theme's menu comes back if you undo."
  - The existing "Placed" / "No placement found" status counts the main menu as placed.
- **Setup guide "Place it on your site":**
  - When `target()` isn't empty, the primary action becomes "Use as my main menu" for the first ready menu, with the old "Get the block, widget or shortcode" link as the secondary.
  - Otherwise it stays as today.
- **Copy change:** the promise text "To roll back, remove the Ashbi block, widget or shortcode: your theme's menu and settings are never changed by this plugin." gets an extra sentence: "If you used “Use as my main menu”, press Undo."
- **Problem notice:** if the option is set but the swap can't apply (menu trashed or deleted, theme switched, target gone), the Mega Menu list shows an inline notice: "Your main menu isn't showing: %reason. Your theme's menu is showing instead." It has buttons "Use another menu" and "Clear".

### Docs

- `readme.txt`: feature bullet, plus an FAQ entry ("How do I replace my theme's menu?").
- `docs/getting-started.md`: put the button first.
- `CHANGELOG.md` "Unreleased".

## Testing (test-first; every test fails before its code exists)

- **PHP unit (`tests/main-menu.php`, run by `npm run test:php`, with WordPress stubs like the other PHP tests):**
  - the location pick order
  - the swap only when the option matches the target
  - fallback for a missing or trashed menu, or empty HTML
  - preview gating: logged-out, wrong nonce, missing capability
  - set/unset handlers: capability, nonce, readiness block, trashed menu, no target
- **WordPress database tests (`tests/wordpress-main-menu.php`, added to the smoke list):**
  - On the real default block theme (Twenty Twenty-Five in wp-env): `target()` finds the header navigation; rendering the header template part with the option set contains the Ashbi menu and not the core navigation markup; unset restores it.
  - With a registered classic location and `wp_nav_menu()`: Ashbi markup and the `has_nav_menu()` override.
  - Multisite: per site (in the multisite job).
- **Browser (`tests/e2e/main-menu.spec.js`):**
  - Default project (block theme): admin clicks "Use as my main menu". A logged-out visitor sees exactly one `.abmm-nav` in the header and no `.wp-block-navigation` in the header. Desktop and phone both work. Undo brings the core navigation back.
  - Compat classic (Twenty Twenty-One): same, plus at phone width exactly one visible menu button.
  - Preview link: admin sees the Ashbi menu; a logged-out visit to the same URL doesn't.
- Strict Plugin Check, i18n check, and all existing suites stay green.

## Left to the builder

- Exact card layout and CSS, matching the existing card styles.
- JS wiring in the existing admin script, following the existing AJAX pattern.
- How the setup guide's state reads the option (re-use `setup_guide_state`).
