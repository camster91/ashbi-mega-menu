# Ashbi Mega Menu

Build a dropdown menu for your WordPress site without code. It's free.

![A site menu open on a computer, with links in columns](.wordpress-org/screenshot-4.png)

**[Get it on WordPress.org](https://wordpress.org/plugins/ashbi-mega-menu/)**, or search for "Ashbi Mega Menu" under **Plugins > Add New** in WordPress.

## What it does

- Start from the pages you already have, a template or a blank menu.
- See the menu on a computer, tablet and phone while you build it.
- Add columns, icons and a featured card to a dropdown.
- Put it on your site with a block, a widget, a shortcode or Elementor.
- Undo a change, or go back to an older saved version.

Nothing changes on your site until you place the menu. The plugin doesn't track you or your visitors.

![The menu editor, with the menu items on the left and a live preview on the right](.wordpress-org/screenshot-2.png)

## Get started

1. Install the plugin and open **Mega Menu** in WordPress.
2. Make a menu and save it.
3. Add the Ashbi Mega Menu block to a test page and check the links on your phone.
4. Put it in your site's header.

The [10-minute guide](docs/getting-started.md) shows each step. The [user guide](docs/user-guide.md) covers headers, backups and fixing problems. Moving from Easy Mega Menu? [Start here](docs/migrate-from-easy-mega-menu.md).

You need WordPress 6.6 or later and PHP 8.2 or later.

More free plugins from Ashbi: [docs/more-free-plugins.md](docs/more-free-plugins.md).

## For developers

```sh
npm ci
npm run build:brand
npm run build:icons
npm run build
npm test
npm run test:php
npm run test:e2e   # needs a disposable WordPress site; see below
npm run package
```

Browser tests run the editor and the public menu in Chromium, Firefox and WebKit (Safari's engine). They need a disposable WordPress site: seed it with `wp eval-file tests/e2e/seed.php` (set `ABMM_DISPOSABLE_TEST=1`), install the browsers with `npx playwright install`, then set `WP_BASE_URL`, `WP_USERNAME` and `WP_PASSWORD` if they differ from the wp-env defaults. CI runs them on every push.

Use Node.js 24.18 or later and PHP 8.2 or later. Block source lives in `src/`; compiled files are in `build/`. Packaging uses an explicit runtime allowlist and produces the plugin ZIP in `dist/`. Build dependencies and CI configuration are available here, and are excluded from the install ZIP.

This plugin uses its own `abmm_` storage and names, and never changes another plugin's data. See the [verification matrix](docs/compatibility.md) for what has been tested, the [security review](docs/security-review.md), and [extending the plugin](docs/extending.md) for hooks and front-end events. SQLite has not been tested.

The brand files are in [the brand kit](design/brand/README.md), and the WordPress.org pictures are in [.wordpress-org](.wordpress-org).

## Privacy and removal

No telemetry, external updater or service account is included. Search runs in the visitor's browser. Administrators can enter external links or image URLs, which may cause visitor requests to those destinations. Deactivating or deleting the plugin keeps its data: menus, archives, profiles, branding and settings come back if you install it again. To remove them when you delete the plugin, first turn on **Delete all data when the plugin is deleted** in **Tools** (on multisite, each site decides for itself). Export menus first if you may want them later.

## Contributing and support

For translation, right-to-left and multisite details see [translations, RTL and multisite](docs/translations-rtl-multisite.md). Developers can extend the plugin with documented hooks and front-end events; see [extending the plugin](docs/extending.md). See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and [support expectations](docs/support-policy.md). Report reproducible problems through [GitHub issues](https://github.com/camster91/ashbi-mega-menu/issues). Support has no guaranteed response time or SLA. Never include credentials, private menu exports or client information.
