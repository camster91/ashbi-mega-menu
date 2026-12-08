// End-to-end checks in every browser engine: the editor saves, and the public
// menu opens and closes with a mouse, a keyboard and on a phone-sized screen.
const { test, expect } = require('@playwright/test');

// pagename works with every permalink setting.
const pagePath = (browserName) => `/?pagename=e2e-${browserName}`;

function watchErrors(page) {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	return errors;
}

test.describe('public menu on desktop', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test('hover opens a panel and a following click keeps it open', async ({ page, browserName }) => {
		const errors = watchErrors(page);
		await page.goto(pagePath(browserName));
		const header = page.locator('.abmm-header').first();
		const trigger = header.locator('[data-abmm-mega-trigger]').first();
		const panel = page.locator('#' + (await trigger.getAttribute('aria-controls')));

		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
		await trigger.hover();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect(panel).toBeVisible();

		await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect(panel).toBeVisible();
		await expect(panel).toContainText(/\S/);

		await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
		expect(errors).toEqual([]);
	});

	test('keyboard opens a panel and Escape closes it and returns focus', async ({ page, browserName }) => {
		await page.goto(pagePath(browserName));
		const trigger = page.locator('.abmm-header [data-abmm-mega-trigger]').first();
		const panel = page.locator('#' + (await trigger.getAttribute('aria-controls')));

		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect(panel).toBeVisible();

		await page.keyboard.press('Escape');
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
		await expect(panel).toBeHidden();
		await expect(trigger).toBeFocused();
	});
});

test.describe('public menu on a phone-sized screen', () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test('drawer opens, drills into a panel, goes back and closes', async ({ page, browserName }) => {
		const errors = watchErrors(page);
		await page.goto(pagePath(browserName));
		const header = page.locator('.abmm-header').first();
		const toggle = header.locator('.abmm-nav__toggle');
		const trigger = header.locator('[data-abmm-mega-trigger]').first();

		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-expanded', 'true');
		await expect(header).toHaveClass(/is-mobile-open/);
		await expect(trigger).toBeVisible();

		await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		const back = header.locator('[data-abmm-back]:visible').first();
		await expect(back).toBeVisible();

		await back.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');

		// The drawer has no separate title row: the bar's toggle turns into the
		// close button in place of the hamburger.
		await expect(toggle).toHaveAttribute('aria-label', 'Close menu');
		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-expanded', 'false');
		await expect(header).not.toHaveClass(/is-mobile-open/);
		await expect(toggle).toBeFocused();
		expect(errors).toEqual([]);
	});
});

test.describe('menu editor', () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test('edits, saves and reloads a menu label', async ({ page, browserName }) => {
		await page.goto(pagePath(browserName));
		const menuId = await page.locator('.abmm-header').first().getAttribute('data-abmm-id');
		expect(menuId).toBeTruthy();

		const errors = watchErrors(page);
		const editorUrl = `/wp-admin/admin.php?page=ashbi-mega-menu&edit=${encodeURIComponent(menuId)}`;
		await page.goto(editorUrl);
		const firstLabel = page.locator('#abmm-nav-items .abmm-nav-label').first();
		await expect(firstLabel).toBeVisible();

		await page.locator('[data-abmm-workflow="design"]').click();
		await expect(page.locator('[data-abmm-workflow="design"]')).toHaveAttribute('aria-current', 'step');
		await expect(page.locator('#abmm-section-panel-design')).toBeVisible();
		await page.locator('[data-abmm-workflow="content"]').click();
		await expect(page.locator('#abmm-section-panel-design')).toBeHidden();

		const label = `Home ${browserName}`;
		await firstLabel.fill(label);
		const saved = page.waitForResponse((response) =>
			response.url().includes('admin-ajax.php') && (response.request().postData() || '').includes('action=abmm_save_menu'));
		await page.locator('.abmm-save-menu').first().click();
		const response = await saved;
		expect((await response.json()).success).toBe(true);

		await page.goto(editorUrl);
		await expect(page.locator('#abmm-nav-items .abmm-nav-label').first()).toHaveValue(label);

		await page.goto(pagePath(browserName));
		await expect(page.locator('.abmm-header .abmm-nav__list').first()).toContainText(label);
		expect(errors).toEqual([]);
	});

	test('keeps advanced settings closed and names the ones in use', async ({ page, browserName }) => {
		await page.goto(pagePath(browserName));
		const menuId = await page.locator('.abmm-header').first().getAttribute('data-abmm-id');
		const errors = watchErrors(page);
		await page.goto(`/wp-admin/admin.php?page=ashbi-mega-menu&edit=${encodeURIComponent(menuId)}`);
		await page.locator('[data-abmm-workflow="design"]').click();

		const title = page.locator('#abmm-advanced-settings > summary');
		// Button shape: an advanced setting that applies on every look (the look owns the shadow).
		const shadow = page.locator('#abmm-cta-style');
		await expect(title).toBeVisible();
		await expect(shadow).toBeHidden();

		await title.click();
		await page.locator('[data-abmm-advanced-group="layout"] > summary').click();
		await shadow.selectOption((await shadow.inputValue()) === 'pill' ? 'square' : 'pill');
		const name = page.locator('#abmm-advanced-summary [data-abmm-advanced-key="cta_style"]');
		await expect(name).toHaveText('Button shape');
		await expect(page.locator('[data-abmm-advanced-group="layout"] .abmm-advanced__count')).toBeVisible();

		await title.click();
		await expect(shadow).toBeHidden();
		await name.click();
		await expect(shadow).toBeFocused();
		expect(errors).toEqual([]);
	});
});

test.describe('editor canvas', () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test('phone frame runs the live menu and selects in the editor; shortcuts zoom', async ({ page, browserName }) => {
		await page.goto(pagePath(browserName));
		const menuId = await page.locator('.abmm-header').first().getAttribute('data-abmm-id');
		const errors = watchErrors(page);
		await page.goto(`/wp-admin/admin.php?page=ashbi-mega-menu&edit=${encodeURIComponent(menuId)}`);
		await expect(page.locator('#abmm-preview .abmm-nav')).toBeVisible();

		const fit = page.locator('[data-abmm-zoom="fit"]');
		await page.locator('.abmm-editor-chrome__label').click();
		await page.keyboard.press('Control+1');
		await expect(fit).toHaveAttribute('aria-pressed', 'false');
		await page.keyboard.press('Control+0');
		await expect(fit).toHaveAttribute('aria-pressed', 'true');

		await page.locator('[data-abmm-preview-viewport="mobile"]').click();
		const frame = page.frameLocator('#abmm-preview iframe.abmm-preview-device');
		const header = frame.locator('.abmm-header');
		await expect(header).toHaveClass(/is-mobile-open/);
		await frame.locator('[data-abmm-mega-trigger]').first().click();
		await expect(header).toHaveAttribute('data-drill-level', '2');

		await frame.locator('[data-abmm-link-id] a').first().click();
		await expect(page.locator('#abmm-mega-editor')).toBeVisible();
		await expect(frame.locator('.abmm-canvas-selected')).toHaveCount(1);
		expect(errors).toEqual([]);
	});
});

