# Changelog

## 1.5.0

- **Family looks**: four looks, Minimal, Editorial, Bold and Glass, each in Light, Dark or Auto, with an Accent color (cobalt #2457FF for new menus). They are the same looks as in every Ashbi plugin, built on the shared Ashbi UI kit. Auto follows each visitor's light or dark setting and shows the matching logo. Bold's button and bar text turn black or white, whichever reads better on the accent.
- Existing menus keep their style, now under "Older styles" in the Design tab, and render exactly as before until a look is picked. Switching back to the older style restores its colors.
- On a look, a changed color applies only to the look, with a "Reset to look" link. The look sets corner shape and shadow.
- The block, the Elementor widget and the shortcode (`look` and `theme`) can use a different look on one page.
- The kit and looks stylesheets load only on sites with a menu that uses a look.
- A see-through header bar keeps its color on Dark and Bold, so its light text stays readable.
- Every color field in the Design tab shows its name again, and "Reset to look" appears after a look color is changed. WordPress's color picker had been hiding both.
- Tested up to WordPress 7.2.

## 1.4.0

- **Use as my main menu**: one click on a menu's card shows it wherever the theme draws its main menu, on block themes (every header design) and classic themes. The theme's menu is hidden, nothing in the theme is changed, and Undo brings it back. "Preview on my site" shows it to the admin first. The menu fills the header row beside the theme's logo and leaves out its own logo there. If the menu is archived or the theme changes, the theme's menu shows again and the menu list says why. The setup guide offers the button as its first choice.
- Screen readers now hear which menu each card's "Use as my main menu", "Undo" and "Preview on my site" control is for.
- The setup guide's "Use as my main menu" button now shows its success message after the page reloads, and moves focus to it.
- "Use another menu" in the "isn't showing" notice now moves keyboard focus to the menu cards, not only the scroll position.
- A card's "Placed" badge now updates as soon as it becomes, or stops being, the main menu.
- Switching to another theme of the same kind (block to block, classic to classic) now also turns the swap off, with the "your theme changed" notice. Choices saved before this keep working.
- On block themes, core's Navigation block no longer renders behind the swapped-in menu, so its scripts and fallback menu lookups don't run. The page looks the same.
- With Elementor Pro, an early check before WordPress has worked out the page no longer decides whether the swap is on for the whole page.

## 1.3.0

- New Editorial and Glass style presets, for seven in all. They match the shared looks in every Ashbi plugin: Editorial adds an accent rule over the dropdown and spaces out column titles, and Glass frosts it with rounded corners, with a solid fallback for browsers without `backdrop-filter`, `prefers-reduced-transparency` and forced colors. Menus keep their look until a new preset is chosen. The look class applies to the standard renderer, not to menus in Easy Mega Menu classic mode.
- Development: a shared Ashbi UI kit in `kit/` (design tokens, admin and front-end CSS, studio script) for all Ashbi plugins. It is not part of the plugin package.

## 1.2.11

- Tested with WordPress 7.2.

## 1.2.10

- Preserve edits made during Save and leave or conflict recovery, and keep drafts from different tabs separate.
- Ignore obsolete preview requests, allow retries, and keep open dropdowns and editor selections attached to their items.
- Coordinate Classic and Ashbi menus on the same page, release listeners when headers are removed, and avoid duplicate ElementsKit layout checks.
- Preserve concurrent site edits during migration, keep failed restores available for retry, and protect existing styles, archives and recovery points.

## 1.2.9

The editor is easier to scan. Nothing visitors see changes.

- **Editor layout**: menu items and settings are on the left. The preview and the dropdown editor are on the right. Narrow screens keep the slide-in panel.
- **Preview size**: the preview canvas is shorter (340 to 560 px, was up to 1,600 px). The desktop frame starts at 400 px and grows when a dropdown opens. Before, the canvas filled most of the window.

## 1.2.8

Easy Mega Menu can now be deleted. Stored menus and what visitors see are not changed.

- **Finish switching**: one button on the switch screen changes `[easy_mega_menu]` to `[ashbi_mega_menu]` in pages, Elementor layouts and widgets, for every status except trash. It saves a backup first, clears Elementor's generated files, reports its counts and can be undone. Both codes render byte-identical headers, and `[ashbi_mega_menu]` now accepts `review_post_id`.
- **No dependence on Easy Mega Menu**: the upgrade copies any missing styles and icons, page assignments made after the import, and the list of menus that came from it.
- **Old codes**: `[easy_mega_menu]` and the old theme helpers are always answered when Easy Mega Menu isn't running. The takeover setting is gone. It stays stored, so a rollback keeps working.
- **Menu**: the import item leaves the sidebar once Easy Mega Menu is deleted and no codes remain. The screen moves under **Tools**.
- **Cache**: saving, archiving or deleting a menu clears NitroPack's cache once per request, and the save status says so. This uses `nitropack_sdk_purge()`, guarded in case NitroPack is missing. It was tested with a stand-in, not with NitroPack itself.
- **Deleting the plugin**: menus are now kept, on existing sites too. A new **Delete all data when the plugin is deleted** choice in **Tools** removes them. On a network, each site chooses for itself.
- **Backups**: a backup with no menus isn't made or listed, and it can't be restored or downloaded. Those made by older versions are cleared out.
- **Site look**: moved to **Advanced settings**, with the choices **Keep the current look** and **Use the Ashbi look**. It asks first when the menu is on your site. Stored values are unchanged.
- **Phone menus**: a tap made before the menu script ran now goes to the real header when it landed on a sticky clone, or when the header was rebuilt.
- **Wording**: fewer mentions of "Classic" and Easy Mega Menu where they no longer help.

## 1.2.7

- **Phone button label (Classic menus)**: the label and icon stay on one row and the button stays on screen, even when a theme forces its own button size. A long label truncates. The logo title is now hidden only on narrow phones.
- **Phone menus on slow connections**: a tap on the menu button before the menu script has run is kept and acted on once, when the script is ready. A very small script in the page head does this, and NitroPack does not delay it. Menu markup does not change.
- **No link on purpose**: a menu item or a link in a dropdown can be marked as having no link, under **More options**. The checklist stops asking for one, and the row shows a **No link** chip. A real address always wins. Visitors see no change.

## 1.2.6

A simpler editor. Stored menus are not changed. Visitors see small fixes: rotating a phone with the drawer open could leave the page unable to scroll, with no menu button, on themes whose sticky header clones the menu; the phone button shows a tap at once; and the native drawer reads as a dialog to screen readers. New menus also start with your site's font.

- **Placement status**: the counts are cleared when anything saves, including the block editor and widgets, and a menu reported as not placed is checked again when you open it.
- **Stored settings with no control**: the Advanced summary now has a **Remove** button for each.
- **Saved versions**: saving twice within a few minutes no longer loses the first save.

- **Calmer**: the dashboard shows one next step with a button instead of a list of steps, and "I've checked it" moved to the Check step. Each row keeps its drag handle and main action, with move, duplicate and remove in a small menu. In the dropdown editor, Layout and the Featured card now come after the links.
- **One path**: a row of steps (Content, Design, Place, Check) replaces the tabs. After saving, the status says **Live where placed** or **No placement found**. The checklist sits at the top of Place, before the ways to place the menu.
- **Design**: presets first, with everything else in one closed **Advanced settings** section. A note names each setting in use and jumps to it, so nothing is hidden and active. Mobile navigation and Product Navigation moved there too. Bar padding and plain markup stay as stored values and filters, not editor fields.
- **Place**: the method recommended for your theme comes first, with a button to the right screen, and the others sit under **Other ways to place it**.
- **Dashboard**: the setup guide is the only progress list, and a card's shortcode sits behind a small reveal.
- **Dropdowns**: new ones start on Simple columns and are called Dropdown. Relationship, CSS classes, per-item icon style and hiding the category bar sit under **More options**, which opens by itself when one is in use. The featured card sits in its own closed section, which also opens by itself when the card has content.
- **History**: saved versions and backups are in one place, reachable from the menu card and the editor.
- **Preview**: the Classic desktop preview now shows the real Classic look, and clicks still select what you click. The toolbar is the device buttons and **Fit**.
- **Guide**: a short, skippable tour for new menus, which you can show again from Help. It keeps its place in this browser only.
- **Wording**: one name for each feature, such as Product Navigation and backup. Nothing is called a draft unless it is one. New menus use your site's font.
- **Docs**: the guides are rewritten in plain English, with new guides for placing, styling, phone menus, undo and fixing problems.
- **History**: restoring a saved version now takes a second click, and each version shows the time to the second.

## 1.2.5

Fixes from a UX and accessibility audit.

- **Both menu styles**: panels open after a short delay and close sooner, a category switches only once the pointer rests on it, and clicking a category no longer holds a panel open. With JavaScript off, every link shows as a plain list. The page behind an open phone drawer is inert, level changes are announced, and high-contrast mode shows the menu button.
- **Classic menus**: tapping a link closes the drawer, every link in a long phone submenu can be reached, a click after hover keeps the panel open, and panels close when focus leaves. Fixes ship in a new stylesheet, `emm-fixes.css`, so imported sites get them without importing again. New filters: `abmm_classic_plain_markup` and `abmm_classic_bar_padding`.
- **Native menus**: panels fit the active category, long first categories start collapsed on phones, opening the drawer no longer focuses search, and colour contrast is fixed in the built-in presets.
- **Editor**: menu cards show whether a menu is placed and whether it needs attention, and every control now marks the menu as changed. Each menu keeps up to 10 saved versions. Archive counts page builder and takeover placements, and permanent delete takes a snapshot. The Easy Mega Menu import lets you choose menus and warns before overwriting edits. Leaving with unsaved changes now warns on every route. New setting: a label for a Classic menu's phone button.
- **Saving**: a save with no edits no longer clears a logo's link target, rel and class, and the plugin's own Elementor widget now counts as a placement when archiving.

## 1.2.4

- **Phone menus**: tapping a section now opens it when the header measures zero wide in its layout column and a script on the site resets open menus it considers hidden. The header keeps a minimum width of 1px while its drawer is open.

## 1.2.3

- **Edit mega menu** now shows in the toolbar on themes that call `wp_body_open()` before their header, such as Hello Elementor, where the toolbar is built before any menu renders.

## 1.2.2

Found by testing 1.2.1 side by side with Easy Mega Menu on a live site.

- **Test pages look like the site after the switch**: while Easy Mega Menu is active, a classic menu on a test page no longer adds a second copy of the stylesheet after the theme's. That copy beat the theme's styles, so buttons and phone drawer items looked different from how they will after the switch. Live pages are not affected.
- **Easy Mega Menu import** lists the shortcodes of the menus your pages actually use, instead of always the first menu, and explains that a plain draft page can open dropdowns in a different place than a full-width header.

## 1.2.1

Found by building a full menu in the editor from scratch, as a site owner would.

- **Easy Mega Menu switch-over safety**: when Easy Mega Menu is inactive, its menus are still stored and nothing handles `[easy_mega_menu]`, WordPress prints the shortcode as text on the site. Administrators now see a warning on the Dashboard, Plugins and Ashbi screens with a link to the import screen. It shows only while a post, Elementor layout or widget still contains `[easy_mega_menu]` (checked at most once an hour), so it goes away once the switch is complete.
- **Product navigation**: the block has a **Use page product navigation** setting (the widget and shortcode already did). The product page URL is optional: left empty, the product name links to the main product page's current address, so it follows later slug changes. The Product Navigation screen explains where product links appear.
- **Classic widget** is named "Ashbi Mega Menu (classic widget)", so Elementor's widget search and the block widget editor no longer list two items with the same name. The block widget editor offers the block instead of the classic widget, and the placement help says so when that editor is in use; placed widgets keep working.
- **Import as copy** numbers repeated copies like Duplicate does; the WordPress-menu import tells identically named Site Editor navigations apart by ID.
- Clearer counts: import previews ("1 item"), Replace-mode warnings, archive placements and snapshot summaries no longer use "(s)". Saving Advanced options confirms it; the import button reads "Import menus".
- **Block alignment**: the Ashbi Mega Menu block offered Wide and Full width, but the site ignored them (and "Additional CSS class(es)"), so a block in a page's content column showed the phone menu. The choice now applies through the block wrapper; blocks without alignment or classes keep their exact markup, and the editor preview is not wrapped twice.
- **Simple-column links** can have a short description, like category links. It is shown under the link on the site and in the preview, and can be styled with the Description font settings and the Elementor widget's Descriptions controls. Links without one keep their exact markup.
- **Logo**: a Media Library button next to the logo and dark-preset logo fields; the image's alternative text fills the logo alternative text when that is empty.
- **Checklist**: a featured card with link text but no link is flagged, because the site hides link text that goes nowhere. The checklist count now uses a proper plural ("1 thing", "2 things"). Clicking a checklist item about one dropdown opens that dropdown's content editor, at the field to fix when there is one.
- **Undo and redo** no longer turn the chosen style preset into Custom: restoring colours is not treated as a colour edit.
- **Editing a dropdown's content** keeps the preview on screen: the canvas gets shorter while the content editor is open, so the open dropdown and the editor fit together.
- **Accessibility**: move, duplicate, remove and icon buttons of menu items, categories, columns and links are renamed as soon as their label changes, instead of announcing the old name until the list is redrawn.
- **Placement help** says to give the menu the full page width: in a narrow column or sidebar it shows the phone menu, even on a wide screen.
- New categories are named "New category" instead of "NEW"; the create-menu button reads "Create menu"; an expanded menu item no longer has a large empty area under its URL.
- The editor's font and height fields use a `data-abmm-style-key` attribute, so they can no longer be confused with the dropdown panels' own `data-abmm-style` attribute.

## 1.2.0

- **Fonts** (Design tab): use the site's own font (theme or Elementor global font) or a custom font list, and set sizes and weights for the menu bar, category titles, links and descriptions, plus menu bar letter spacing and letter case. Sizes apply to the desktop menu; the phone drawer keeps its touch-friendly text.
- **Dropdown height** (Design tab): keep the default, grow to fit all links, cap at a height and scroll, or use one fixed height.
- Both work for Ashbi menus and imported Classic menus, are saved only when set, and print a small stylesheet scoped to that menu: menus that don't use them render exactly as before. Each group has a "Reset to default" button, and the editor preview updates live.
- **Elementor widget** "Ashbi Mega Menu" (loaded only when Elementor is active): pick a menu, optionally show product navigation, and style the menu bar, category titles, links and descriptions with Elementor's typography and colour controls, so Elementor global fonts apply. The dropdown background and height can be set per widget. Shortcodes, the block and the WordPress widget are unchanged.
- **Edit mega menu** in the toolbar on pages that show a menu, for administrators, linking to that menu's editor (one link per menu when a page shows several).
- **Undo and redo** in the menu editor for the current session (buttons, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z or Ctrl+Y outside text fields).

## 1.1.0

- Switch from Easy Mega Menu without visible changes. **Easy Mega Menu import** (under Ashbi Mega Menu) reads Easy Mega Menu's menus, product profiles, product branding and page assignments without changing them, shows what will be copied and anything that cannot be copied exactly, keeps menu IDs, and saves a snapshot first. Existing Ashbi menus, profiles, branding and page assignments with the same ID are kept unless you choose to replace them; re-running the import refreshes what earlier imports created. Product settings are saved with the same locking and verification as the Product Navigation screens.
- Classic look: imported menus render with Easy Mega Menu's own markup (`emm-` classes and `--emm-*` variables), stylesheet and script, so site CSS written for Easy Mega Menu keeps working. The importer copies the site's Easy Mega Menu stylesheet and icon sprite into uploads, so custom icons keep their exact artwork after Easy Mega Menu is deactivated. A **Site look** setting switches a menu to Ashbi's style deliberately.
- **Handle [easy_mega_menu] shortcodes**: after Easy Mega Menu is deactivated, Ashbi answers its shortcode (with `id`, `context`, `presentation` and `review_post_id`) and the `emm_render_menu()` / `emm_get_menu()` theme helpers, so header templates need no edits. Reactivating Easy Mega Menu switches back at once.
- Classic assets keep NitroPack's `nitro-exclude` marker, like Easy Mega Menu's. Sites whose menus are all classic no longer load Ashbi's own stylesheet.
- Optional fix for classic menus: **Let long phone submenus scroll to the last link** (off by default) for Easy Mega Menu's phone drawer, where the last links of a long category could not be reached.
- The editor's phone and tablet previews show classic menus with their own markup and styles, and clicking a category or top item there selects it.
- Menus created in Ashbi are unchanged.

## 1.0.4

- Start ordinary sites with neutral defaults: blank menus have no visible call to action, and contextual navigation is an optional module.
- Generalize contextual navigation for products, services, departments, documentation and locations without inferring behavior from menu labels.
- Preserve the contextual module automatically for upgrades that already contain profile or branding data.
- Complete removal of dynamic recovery drafts and package third-party notices in the WordPress.org-compatible text format.
- Preserve numeric menu IDs, including zero, across imports, administration, block/widget and shortcode placement.
- Validate every portable export against bounded importer limits (500 menus, 10 MiB overall, 1 MiB per menu, 100,000 nodes, depth 32). Oversized downloads fail clearly; stored recovery snapshots still restore in place.
- Serialize product-profile and branding mutations, refresh option caches under lock, reject stale revisions, and verify saved data before confirming success.
- Preserve administrator-specific recovery drafts on failures and prevent non-Latin duplicate profile IDs from replacing existing records.
- Guide menu setup through Create, Edit & save, Place and Verify; separate configured content from actual live-site verification, collapse advanced tools, and preserve/download stale drafts.

## 1.0.3

- Product-branding save redirects now carry a session nonce; unsigned or invalid status notices are ignored while the editor remains usable.
- Reject structured query values and verify notice handling in real WordPress regression tests.

## 1.0.2

- Serialize all menu collection mutations and refresh caches inside the shared lock.
- Fix CLI import limits and stop imports if a recovery backup cannot be saved.
- Add administrator backup export and explicitly confirmed, revision-checked restoration.
- Align dashboard/editor readiness and hide the unpublished composition choice.
- Correct URL controls across stacked editor fields; add save/retry and interaction regressions.
- Add placement, recovery, compatibility and maintenance documentation.
- Remove unloaded/clipped editor screenshots pending fresh browser captures.

## 1.0.1

- Add a consistent navigation mark and scoped admin identity.
- Add WordPress directory banners/icons, editable artwork and a social preview.
- Add genuine local admin screenshots and brand documentation.
- Preserve stored menus and frontend navigation behavior.

## 1.0.0

- Initial independent open-source distribution with generic starter content.
- Visual menu editor, block, shortcode, widget, import/export and product navigation.
- Optional enhanced mobile navigation and local menu search.
- Isolated storage, licensed icons and reproducible release packaging.

WordPress.org submission and approval are pending.
