// "Use as my main menu": the admin switches the seeded "E2E main menu" in for the
// theme's own menu, a logged-out visitor sees exactly one working menu in the
// site header on a computer and a phone, the preview is admin-only, and Undo
// brings the theme's menu back. Runs on the default block theme (browsers job)
// and on Twenty Twenty-One (compat "classic"); other compat setups skip it.
const { test, expect } = require('@playwright/test');

const setup = process.env.ABMM_E2E_SETUP || '';
const classic = 'classic' === setup;
const visitor = { storageState: { cookies: [], origins: [] } };
// The theme's site header, not a menu's own <header> element.
const SITE_HEADER = classic ? '#masthead' : 'header.wp-block-template-part';
const LIST = '/wp-admin/admin.php?page=ashbi-mega-menu';

test.skip(!['', 'classic'].includes(setup), 'Only the default block theme and the classic theme setup.');
test.describe.configure({ mode: 'serial' });

function card(page) {
	return page.locator('.abmm-menu-card', { has: page.getByRole('heading', { name: 'E2E main menu' }) });
}

async function undoEverywhere(browser) {
	const context = await browser.newContext();
	const page = await context.newPage();
	await page.goto(LIST);
	await page.evaluate(async () => {
		const body = new FormData();
		body.append('action', 'abmm_unset_main_menu');
		body.append('nonce', window.abmmAdmin.nonce);
		await fetch(window.abmmAdmin.ajaxUrl, { method: 'POST', body, credentials: 'same-origin' });
	});
	await context.close();
}

function watchErrors(page) {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	return errors;
}

test.afterAll(async ({ browser }) => {
	// Later specs expect the theme's own header.
	await undoEverywhere(browser);
});

test('admin previews, then switches the main menu on', async ({ page, browser }) => {
	await page.goto(LIST);
	const box = card(page);
	await expect(box.getByRole('button', { name: 'Use as my main menu' })).toBeVisible();
	// Screen readers hear which menu each card's button is for.
	await expect(box.getByRole('button', { name: 'Use as my main menu: “E2E main menu”', exact: true })).toBeVisible();
	await expect(box.locator('[data-abmm-unplaced]')).toBeVisible();

	// Preview: the admin sees the Ashbi menu; the same link shows a visitor the normal site.
	const preview = await box.getByRole('link', { name: /Preview on my site/ }).getAttribute('href');
	await page.goto(preview);
	await expect(page.locator(SITE_HEADER + ' .abmm-main-menu-slot')).toHaveCount(1);
	const outsider = await browser.newContext(visitor);
	const outsiderPage = await outsider.newPage();
	await outsiderPage.goto(preview);
	await expect(outsiderPage.locator(SITE_HEADER + ' .abmm-main-menu-slot')).toHaveCount(0);
	await outsider.close();

	await page.goto(LIST);
	await card(page).getByRole('button', { name: 'Use as my main menu' }).click();
	await expect(card(page).locator('.abmm-status--main')).toBeVisible();
	await expect(card(page).getByRole('button', { name: 'Undo' })).toBeFocused();
	// The card's badge says Placed without a reload.
	await expect(card(page).locator('[data-abmm-placed]')).toBeVisible();
	await expect(card(page).locator('[data-abmm-unplaced]')).toBeHidden();
});

test.describe('a visitor on a computer', () => {
	test.use({ ...visitor, viewport: { width: 1280, height: 800 } });

	test('sees one Ashbi menu with its full bar, beside the theme logo', async ({ page }) => {
		const errors = watchErrors(page);
		await page.goto('/');
		const header = page.locator(SITE_HEADER);
		await expect(header.locator('.abmm-nav')).toHaveCount(1);
		await expect(header.locator('.wp-block-navigation')).toHaveCount(0);
		await expect(header.locator('.abmm-force-mobile')).toHaveCount(0);
		await expect(header.locator('.abmm-nav__toggle')).toBeHidden();
		await expect(header.locator('.abmm-nav__bar').getByText('E2E Main Brand')).toHaveCount(0);
		if (classic) {
			await expect(header.locator('.menu-button-container')).toBeHidden();
		}
		const trigger = header.locator('[data-abmm-mega-trigger]').first();
		await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect(page.locator('#' + (await trigger.getAttribute('aria-controls')))).toContainText('First product');
		expect(errors).toEqual([]);
	});
});

test.describe('a visitor on a phone', () => {
	test.use({ ...visitor, viewport: { width: 390, height: 844 } });

	test('sees exactly one menu button, and it opens the menu', async ({ page }) => {
		const errors = watchErrors(page);
		await page.goto('/');
		const header = page.locator(SITE_HEADER);
		const buttons = header.locator('button:visible');
		await expect(header.locator('.abmm-nav__toggle')).toBeVisible();
		await expect(buttons).toHaveCount(1);
		await header.locator('.abmm-nav__toggle').click();
		await expect(header.locator('.abmm-nav__toggle')).toHaveAttribute('aria-expanded', 'true');
		await expect(page.getByRole('link', { name: 'About' }).first()).toBeVisible();
		expect(errors).toEqual([]);
	});
});

test('Undo brings the theme menu back', async ({ page, browser }) => {
	await page.goto(LIST);
	await card(page).getByRole('button', { name: 'Undo' }).click();
	await expect(card(page).getByRole('button', { name: 'Use as my main menu' })).toBeVisible();
	await expect(card(page).locator('[data-abmm-unplaced]')).toBeVisible();
	const outsider = await browser.newContext(visitor);
	const outsiderPage = await outsider.newPage();
	await outsiderPage.goto('/');
	await expect(outsiderPage.locator(SITE_HEADER + ' .abmm-main-menu-slot')).toHaveCount(0);
	if (!classic) {
		// Core puts the class on the <nav> and on its inner list: count the block itself.
		// Since WordPress 7.2 the theme's phone overlay holds a menu of its own; count only the top one.
		await expect(outsiderPage.locator(SITE_HEADER + ' nav.wp-block-navigation:not(.wp-block-navigation nav)')).toHaveCount(1);
	}
	await outsider.close();
});
