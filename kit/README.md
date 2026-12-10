# Ashbi UI kit

The shared look and builder for every free Ashbi plugin: Mega Menu, Testimonials, Portfolio Grid and Subscriptions. The rules behind it are in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). The mockups are on the Ashbi Plugins design canvas.

This folder is source only. It is not part of the Mega Menu ZIP.

## What's inside

| File | What it does |
| --- | --- |
| `src/front.css` | Front-end tokens, the seven looks (Minimal, Editorial, Bold, Glass, Glow, Brutal, Aura), Corners (sharp, soft, round), Shadow (none, soft, hard), Font (serif, grotesk, mono), light, dark and auto themes, layouts (grid, masonry, bento, slider, list) and shared parts (card, pill, button, badge, avatar, placeholder). Every selector is inside `:where()`, so any theme can override it, except the Font rule: a theme's own heading font would otherwise always win. |
| `src/admin.css` | The Studio admin screen: header, tabs, cards, steps, live preview, inspector, presets, swatches and the "Add to your site" box. |
| `src/studio.js` | The builder. Give it a list of fields and it draws the controls, writes the shortcode as you change them, and loads a live preview from your plugin. It has no dependencies. |
| `src/looks.php` | The one list of looks, corners, shadows and fonts, with translatable labels. Defines `<prefix>_kit_looks()`, `_kit_corners()`, `_kit_sanitize_look()`, `_kit_sanitize_corners()`, `_kit_options()`, the Shadow and Font equivalents, `_kit_resolve()`, `_kit_placement_options()`, `_kit_font_stack()` and `_kit_site_match()`. Every setting, block, widget, shortcode and Studio reads it: never copy the list into a plugin. |
| `build.js` | Copies the kit into a plugin and swaps `__P__` for that plugin's prefix and `__DOMAIN__` for its text domain. |

## Add it to a plugin

```sh
node kit/build.js --prefix ashbpg --domain ashbi-portfolio-grid --out ../ashbi-portfolio-grid/assets/ashbi-ui
```

Each plugin ships its own prefixed copy. With two Ashbi plugins active, `.ashbpg-card` and `.ashbte-card` never clash, and each plugin can update on its own schedule.

### Front end

Wrap the output in the kit class, then set the look, theme and accent:

```php
printf(
	'<div class="ashbpg-ui" data-ashbpg-look="%s" data-ashbpg-theme="%s" style="--ashbpg-accent:%s;--ashbpg-cols:%d">',
	esc_attr( $look ), esc_attr( $theme ), esc_attr( $accent ), (int) $columns
);
```

Then use the parts: `ashbpg-layout-grid`, `ashbpg-card`, `ashbpg-pill` (`aria-pressed`), `ashbpg-button`, `ashbpg-muted`.

### Admin Studio

```js
window.ashbpgStudio.init(document.getElementById('ashbpg-studio'), {
	shortcode: 'ashbi_portfolio',
	fields: [
		{ key: 'layout', type: 'seg', label: 'Layout', options: [['grid', 'Grid'], ['bento', 'Bento'], ['list', 'List']], default: 'grid' },
		{ key: 'look', type: 'preset', label: 'Look', default: 'minimal' },
		{ key: 'accent', type: 'swatch', label: 'Accent', default: '#2457ff' }
	],
	preview: { url: ajaxurl, action: 'ashbpg_preview', nonce: '…' }
});
```

The preview endpoint must check a nonce and the user's capability, sanitize every attribute, and return `wp_send_json_success( array( 'html' => do_shortcode( … ) ) )`.

Include `assets/ashbi-ui/looks.php` once when the plugin loads. Pass `<prefix>_kit_options( 'looks' )` and `<prefix>_kit_options( 'corners' )` to JavaScript (blocks, Studio) instead of writing the list again.

### Corners

Print `data-<prefix>-corners="sharp|soft|round"` on the same wrapper as the look, only when it is set. Empty means the look's own corners.

### Shadow and Font

Print `data-<prefix>-shadow="none|soft|hard"` and `data-<prefix>-font="serif|grotesk|mono"` on the same wrapper, only when set. Pass values through `<prefix>_kit_resolve( 'shadows'|'fonts', $placement, $saved )`: a placement's `look` or `theme` means "none, whatever the preset says". Fonts are system fonts only.

### Match my site

`<prefix>_kit_site_match()` reads the active theme's accent, corners and light or dark background. Use it to fill in fields when someone clicks; never save it for them. `<prefix>_kit_site_match_notice()` gives the message to show.

## Add a look

1. Add it to `src/looks.php` (label and a short hint).
2. Add its light, dark and auto rules to `src/front.css`, before the Corners rules, plus reduced-motion and forced-colours guards.
3. Add it to the Studio fallback list in `src/studio.js` and to `test/kit.test.js`.
4. Rebuild every plugin's kit and run each plugin's look and contrast tests.

## Shared shortcode attributes

Use the same names in every plugin: `layout`, `columns`, `limit`, `look`, `corners`, `shadow`, `font`, `theme`, `accent`, `filters`, `heading`, `class`. Keep older names working as aliases.

## Test

```sh
node --test kit/test/*.test.js
```

## Versions

- **1.2.0**: a Shadow option (none, soft, hard), a Font option (serif, grotesk, mono; system fonts only) and "Match my site", which reads the theme's accent, corners and light or dark background. Studio takes an optional `match` config.
- **1.1.0**: three new looks: Glow (deep surfaces, soft accent light), Brutal (thick outlines, hard shadow) and Aura (soft pastel gradients, round corners). A Corners option (sharp, soft, round). `looks.php`: one shared, translatable list of looks for every plugin. `build.js` now needs `--domain`. Aura's gradient uses the new `--<prefix>-card-image` token, so `--<prefix>-card-bg` stays a plain colour.
- **1.0.1**: the focus ring uses the text colour (the old light orange was under 3:1 on white), and sits inside pills and buttons. Auto on a dark system keeps the Bold, Editorial and Glass cards. Editorial keeps its accent rule over cards. The Studio's tablet and phone previews show those layouts (container queries), and the Studio says "Preview updated." instead of re-reading the whole preview. Pass an `updated` string in `i18n` to translate it.
- **1.0.0**: first release.
