# Get started

This guide takes you from nothing to a working menu on your site. It takes about 10 minutes.

You only need the steps on this page. Everything else in the plugin is there for when you want more. See the [user guide](user-guide.md) when you are ready.

## What you need

- WordPress 6.6 or newer.
- PHP 8.2 or newer. PHP is the language WordPress runs on. Your web host can tell you which version you have.
- A MySQL or MariaDB database. Most WordPress sites have one. SQLite has not been tested.

## Step 1: Install the plugin

1. In WordPress, go to **Plugins**, then **Add Plugin**, then **Upload Plugin**.
2. Upload the plugin ZIP file.
3. Click **Activate**.

A new **Mega Menu** item now shows in the WordPress sidebar.

Your site looks the same as before. Nothing changes for visitors until you place a menu.

## Step 2: Create a menu

1. Click **Mega Menu** in the sidebar.
2. Pick how you want to start.

![Mega Menu with no menus yet, the three starting choices](images/01-welcome.png)

- **Start from your pages** is the fastest choice if your site has pages. Tick the pages you want. Pages with a parent page go in that parent's dropdown.
- **Use a template** gives you a sample menu to change. Replace every sample word and link.
- **Start from scratch** gives you an empty menu.

Then type a name at the top of the editor, such as "Main menu". Visitors do not see this name on the page, but screen readers read it out, so keep it clear.

## Step 3: Add your links

The editor has four steps along the top: **Content**, **Design**, **Place** and **Check**. You start on **Content**.

![Editor on Content, with a few items and the preview showing](images/06-editor-overview.png)

1. Click **Add item**.
2. Type the words people will see in **Label**.
3. Choose a **Type**. A **Link** goes straight to one page. A **Dropdown** opens a panel with more links.
4. For a **Link**, click the link button and search for your page.
5. For a **Dropdown**, click **Edit content**, then **Add link**. Add each link, then click **Back to menu**.

To change the order, drag a row. Or click its **⋯** button and choose **Move up** or **Move down**.

On desktop, the editor shows your settings on the left and the preview on the right. The preview updates as you work. Choose **Mobile** in the preview toolbar to see the phone menu.

## Step 4: Pick a look

1. Click **Design**.
2. Click a look: **Minimal**, **Editorial**, **Bold** or **Glass**.
3. Pick **Light**, **Dark** or **Auto** (Auto follows each visitor's light or dark setting).

That is all most people need. You can skip the rest of this screen.

## Step 5: Save

Click **Save changes** at the top.

Saving is the only step. There is no separate "publish" button. Once your menu is on your site, every save shows up there right away. That is why it helps to check your work before you save.

## Step 6: Put the menu on your site

The quickest way: on the **Mega Menu** screen, press **Use as my main menu** on your menu's card. Visitors then see your menu where your theme showed its own menu, and the old one is hidden. Press **Preview on my site** first to see it before visitors do. Press **Undo** to bring your theme's menu back. The button shows when your theme has a main menu spot the plugin can find, and the menu's checklist is clear.

If you don't see the button, or you want the menu somewhere else:

1. Click **Place**.
2. Look for the method marked **Recommended for your theme**.
3. Follow the steps shown there. A button takes you to the right screen when there is one.

The plugin picks the method that suits your theme. If you want more detail, read [how to place your menu](place-your-menu.md).

![Place on a block theme](images/19-place-step.png)

Keep your old menu for now. That way visitors can always find their way while you test.

## Step 7: Check it

Click **Check**, then click **View site**. On a real page, try these:

- Click every link. Each one should go to the right page.
- Open each dropdown with your mouse.
- Open each dropdown with your keyboard. Press **Tab** to move, **Enter** to open and **Esc** to close.
- Open the menu on a phone. Go into a section, go back, then close it.

## Step 8: Remove your old menu

Used **Use as my main menu**? Your theme's menu is already hidden, so you can skip this step.

When the new menu works, remove your theme's old menu. Now you have one menu, not two.

To go back, remove the new menu from your header and put the old one back. This plugin never changes your theme's menu.

You are done.

## What to read next

- [Place your menu](place-your-menu.md): every way to add a menu to your site.
- [Style your menu](style-your-menu.md): colors, fonts and layout.
- [Phone menus](phone-menus.md): how your menu works on small screens.
- [Undo mistakes](undo-and-history.md): undo, History and backups.
- [Switch from Easy Mega Menu](migrate-from-easy-mega-menu.md): move your menus over.
- [Fix a problem](troubleshooting.md): common problems and how to solve them.
- [User guide](user-guide.md): every feature and option.
