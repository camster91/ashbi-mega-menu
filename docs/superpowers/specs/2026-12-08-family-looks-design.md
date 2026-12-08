# Family looks for Mega Menu (and Testimonials) — design

Date: 2026-12-08. Owner: Cameron. Status: draft for approval (builder check done).

## Why

Cameron wants every Ashbi plugin to look "pro level, visually amazing" and to look like one family on a site that runs more than one of them. The family has four looks — **Minimal, Editorial, Bold, Glass** — each in **light, dark or auto**, with **cobalt `#2457FF`** as the default accent (kit/DESIGN-SYSTEM.md §5–6). Portfolio Grid and Subscriptions already ship the shared kit (`assets/ashbi-ui`, kit 1.0.0) byte for byte. Testimonials has the same four looks and themes but in its own hand-written CSS. Mega Menu, the family's reference plugin and the only one live on WordPress.org, is the outlier: seven colour presets (Clean, Dark, Soft, Bold, Minimal, Editorial, Glass), default accent `#1a73e8`, no light/dark/auto, and no look control in its block or Elementor widget.

## Goals

1. Mega Menu offers the four family looks and the three themes, with cobalt as the default accent for new menus.
2. Mega Menu uses the shared kit (`kit/src/front.css` built with prefix `abmm`), so the looks come from the same source as the other plugins.
3. The look and theme can be picked in the Design tab, and overridden per placement in the block and the Elementor widget.
4. Testimonials moves onto the same kit (prefix `ashbte`), so all four plugins ship one identical kit.

## Non-goals

- Loading Mega Menu's stylesheet only where a menu renders. It loads everywhere on purpose today (avoids layout shift on Elementor sites). Separate piece of work.
- Rewriting Mega Menu's `frontend.css`. The family looks are layered on top of it.
- Changing the kit itself or its version. All four plugins stay on kit 1.0.0; anything menu-specific lives in Mega Menu's own CSS.
- New layouts, fonts or features.

## Anti-goals (failure even if it "works")

- **An existing site looks different after updating.** Cameron chose this explicitly: existing menus keep their current look until the owner switches.
- A look that changes the site's fonts or text colour (kit rule: looks change shape and depth only).
- Unreadable text: every look × theme must meet WCAG AA contrast, including Bold's accent-filled parts with a custom accent.
- Losing a menu's colours when someone tries a family look and switches back.

## Decisions Cameron made

- **Existing menus keep their look (option A).** The old presets remain, labelled as older styles, untouched.
- **Approach 1: use the kit** (not a fourth hand-written copy, not a full rewrite).
- No mockups needed; write the design.
- **Dark theme darkens the whole menu**, top bar included, not just the dropdowns.

## How it works

### Settings (per menu)

Two new settings next to the existing `preset`:

| Key | Values | Default for existing menus | Default for new menus |
|---|---|---|---|
| `look` | `''`, `minimal`, `editorial`, `bold`, `glass` | `''` (no family look: render exactly as today) | `minimal` |
| `theme` | `light`, `dark`, `auto` | `light` (ignored while `look` is `''`) | `light` |

- `look = ''` means "older style": the menu renders from `preset` and its stored colour fields exactly as today. No migration, no rewrite of stored settings.
- New menus (`new_menu_settings()`, the setup guide's starter menus, "Start from your pages", duplicated-from-blank) get `look = minimal`, `theme = light`, `accent = #2457ff`. A duplicated menu keeps its source's `look`/`theme`.
- **Family-look colours are stored separately** (my call, from the builder check): `look_accent` (hex) and `look_colors` (a map holding only the colour fields the owner changed while on a family look). The older style's `preset`, `accent` and colour fields are never written while a family look is on, so switching back restores the older style exactly, even after edits.
- When an older-style menu first switches to a family look, `look_accent` starts as the menu's current `accent`, so the owner's brand colour carries over (my call). New menus start with `#2457ff`.
- A placement override (`look=` on the block, widget or shortcode) on an older-style menu uses the look's tokens with the menu's `look_accent` (or its `accent` when `look_accent` is empty). The older preset's other colours are not carried into it.
- Sanitising: unknown `look` → `''`; unknown `theme` → `light`; `look_colors` keeps only known colour keys with valid hex values.
- **Imports** (my call): an Ashbi JSON export/import keeps `look`, `theme`, `look_accent` and `look_colors`; a missing key means `''`. Easy Mega Menu and WordPress-menu imports always get `look = ''`. Round-trip tests cover both.
- **Classic menus** (`render_mode = emm-classic`, the Easy Mega Menu renderer) don't get family looks (my call): the Look cards are replaced by one line, "Family looks aren't available for menus in Classic mode." A placement `look=` on a Classic menu is ignored.

### What each look means for a mega menu

The kit defines looks for cards. Mega Menu maps them onto its parts: the **bar** (top navigation), the **panel** (the dropdown), the **sidebar/tabs** inside the panel, **cards/columns**, and the **CTA button**.

| Look | Bar | Panel | Inside the panel |
|---|---|---|---|
| Minimal | Light: inherits page; dark: dark surface. 1px bottom border (kit `--abmm-border`) | Opaque theme surface, 1px border, 12px radius, no shadow | Active item: kit surface tint; accent only on hover/active text and focus |
| Editorial | Light: inherits page; dark: dark surface | 0 radius, no border, no shadow, 2px accent rule on top | Column titles letter-spaced (keeps today's `abmm-look--editorial` treatment) |
| Bold | Accent background, text in accent-ink | 18px radius, medium shadow | Active item filled with accent, accent-ink text |
| Glass | Light: inherits page; dark: dark translucent surface | Translucent blurred surface, 18px radius, layered shadow (today's `abmm-look--glass` treatment) | Translucent sidebar; solid fallback for `prefers-reduced-transparency` and forced colours |

- **Panels are always opaque except Glass.** The kit's Minimal card is transparent; a dropdown over page content can't be. Light surface = `#ffffff`; dark surface = `#16161a` (from today's Dark preset), sidebar `#1e1e24`, active `#2a2a32`. Glass keeps its fallback rules.
- **Text colour:** bar text inherits the page (kit rule). Inside panels, text uses the theme surface's ink: light theme inherits; dark theme uses `#f2f2f5`, muted `#a0a0ab` (from today's Dark preset).
- **Accent:** `accent` setting → `--abmm-accent`. Accent-ink (text on accent) is chosen automatically for contrast (black or white), not stored.
- **Theme:** `light` = light surfaces; `dark` = dark surfaces; `auto` = light, switching to dark under `prefers-color-scheme: dark`.
- **The bar under each theme (Cameron's decision: the whole menu).** Light: the bar inherits the page (transparent, page text colour), except Bold. Dark: the **whole menu** is dark, bar included: bar surface `#111114`, bar text `#e8e8ed` (from today's Dark preset), panels and drawer as above; Bold's bar stays accent-filled. Auto: light rules, switching to the dark rules under `prefers-color-scheme: dark`. With `header_transparent` on, a Dark/Auto-dark bar keeps its dark surface at reduced opacity only if the contrast test still passes; otherwise it stays solid.
- **Dark logo:** today `preset = dark` shows the menu's dark logo. With a family look: theme `dark` shows the dark logo; theme `auto` shows both and lets CSS pick by colour scheme (a `<picture>`/media approach is the builder's call). Menus without a dark logo always show the normal one.
- **Mobile drawer** follows the same surface/theme rules as the panel.

### Where the CSS lives

- `node kit/build.js --prefix abmm --out assets/ashbi-ui` ships `assets/ashbi-ui/front.css` (≈8 KB, kit 1.0.0, unchanged). It is enqueued only when at least one rendered menu has a family look (same rule the main-menu swap CSS uses: register, enqueue on render; if Mega Menu's existing head-enqueue rule is needed to avoid layout shift, follow it for this file too — builder's call, documented in the plan).
- A new `assets/css/looks.css` maps kit tokens onto Mega Menu's tokens and holds the bar/panel/sidebar rules in the table above. Every selector in `:where()`. It applies only under the wrapper `.abmm-ui[data-abmm-look]`, so menus with `look = ''` are untouched (pinned by a test that renders an older-style menu and compares its markup and inline tokens to today's).
- The existing `abmm-look--editorial` / `abmm-look--glass` classes keep working for older-style menus whose `preset` is editorial/glass.
- **Token precedence** (my call): the `.abmm-ui` wrapper sits on the menu's outer `abmm-header` element. For an older-style menu nothing changes: the same inline `--abmm-*` tokens are printed as today. For a family-look menu, the inline per-menu colour tokens are **not** printed; `looks.css` sets them from the kit and the theme, and only the keys in `look_colors` (plus `--abmm-accent` from `look_accent`) are printed inline, so they win. Kit tokens that share names with Mega Menu tokens (`--abmm-radius`, `--abmm-border`, `--abmm-muted`) take the kit's value on family-look menus.
- **Non-colour settings under a family look** (my call): the look owns corner radius and shadow, so `border_radius` and `shadow` are hidden in the Design tab and ignored while a family look is on (kept in storage). Everything else still applies: presentation, layout, widths, columns, nav alignment, CTA style, uppercase categories, icon size and icon colours (icon colours go into `look_colors` when changed). Elementor Style-tab values are per-placement choices and still win over the look.
- **Colour fields on a family look:** the existing three colour groups ("Top menu item colors", "Icon styling", "Panel & brand colors") stay where they are. On a family-look menu they show the look's current values and write to `look_colors`; each changed field gets a small "Reset to look" link. The Accent picker at the top writes `look_accent`.
- **`header_bg` / `header_transparent`:** `header_transparent` still works under a family look (it's a layout choice). `header_bg` follows the bar rule below unless changed into `look_colors`.

### Admin (Design tab)

- Top of the Design tab: **Look** — four cards (Minimal, Editorial, Bold, Glass) with a live preview, then **Theme** (Light · Dark · Auto) and **Accent** (swatch + picker, cobalt first).
- Below, collapsed: **Older styles** — the seven presets as today, for menus that use them. A menu with `look = ''` opens with "Older styles" expanded and its current preset selected, plus one line: "Your menu uses an older style. Pick a look above to switch; you can switch back any time."
- Picking a family look on an older-style menu shows the preview immediately and saves only on Save (as the Design tab does today).
- Advanced settings counter (admin-advanced.js `activeKeys`) treats a family look as its own baseline, so picking a look doesn't count as "N changed settings".

### Block and Elementor widget

- Block `ashbi-mega-menu/mega-menu`: new attributes `look` (`''` = use the menu's setting, or one of the four) and `theme` (`''` = menu's setting, or light/dark/auto). Inspector controls: two selects, "Use menu's setting" first.
- Elementor widget: the same two controls in its Style tab, "Use menu's setting" default.
- Shortcode: `look` and `theme` attributes with the same meaning (DESIGN-SYSTEM §6). A placement override on an older-style menu switches that placement to the family look.
- The "Use as my main menu" swap uses the menu's own setting.

### Testimonials

- Vendor the kit: `node kit/build.js --prefix ashbte --out ../ashbi-testimonials/assets/ashbi-ui`.
- **Markup** (my call): add the kit wrapper (`ashbte-ui`, `data-ashbte-look`, `data-ashbte-theme`) **alongside** the existing `.ashbte` / `.ashbte--theme-*` classes, so theme CSS that targets the old classes keeps working. An empty look (old saved presets) renders as Minimal, which is what the front end already falls back to; the unreachable "original card style" CSS is removed.
- Replace its hand-written look/theme rules (`assets/css/frontend.css` ≈ lines 507–565 and the light/dark/auto block) with the kit; keep Testimonials-only tokens (stars, verified badge, action-text contrast).
- Known visible change: card radius 14px → 12px (kit value), and any small differences between its Glass/dark values and the kit's. Cameron accepts kit values as the family standard; the PR lists every visible difference with before/after screenshots.
- **Timing:** Testimonials is in WordPress.org review. This lands as its own PR after the 1.4.0 release, and is not sent to the reviewer until it is released normally.

## Testing (test-first)

- Stub PHP: settings defaults (existing vs new menus), sanitising, duplicate/import keep look, look switch keeps stored colours, older-style menu renders byte-identical to before.
- JSDOM: Design tab look/theme/accent controls, "Older styles" behaviour, advanced counter.
- wp-env smoke: render each look × theme; kit CSS enqueued only when a family look renders.
- Playwright (TT25 and TT21, desktop and phone): each look × theme opens and is usable; axe contrast check on bar, panel, active item and CTA for all 12 combinations, plus Bold with a light custom accent (e.g. `#ffd400`) to prove accent-ink switches.
- Visual: screenshot each look × theme for the PR and for refreshed WordPress.org screenshots.
- Testimonials: existing suite plus screenshots before/after per look × theme.

## Releases

- Mega Menu: feature PR → release 1.5.0 PR (same pattern as 1.4.0). Upload waits for Cameron's approval.
- Testimonials: separate PR, released after its 1.4.0.
- WordPress.org screenshots for Mega Menu refreshed to show the family looks (and the main-menu button).

## Left to the builder

- Exact CSS for each part, as long as the table above and the contrast tests hold.
- How `auto` picks the dark logo.
- Whether `assets/ashbi-ui/front.css` loads in the head (like `frontend.css`) or on render, decided by the layout-shift test on Elementor.
- Preview rendering details in the Design tab.
