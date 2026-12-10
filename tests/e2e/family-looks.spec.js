// Family looks on the site: every look (seven, kit 1.1.0) in every theme opens without errors and
// passes axe's colour-contrast rule on the bar, an open panel, its active item
// and the button, at desktop and phone sizes. Bold with a light yellow accent
// gets dark text; Auto follows the visitor's colour scheme, logo included; and
// a menu in an older style is not touched by the family-look styles.
const fs = require('node:fs');
const { test, expect } = require('@playwright/test');

const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const LOOKS = ['minimal', 'editorial', 'bold', 'glass', 'glow', 'brutal', 'aura'];
const THEMES = ['light', 'dark', 'auto'];

function watchErrors(page) {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text());
	});
	return errors;
}

async function contrast(page) {
	// Measure colours after fades finish, not halfway through them.
	await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
	if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: AXE });
	const violations = await page.evaluate(async () => {
		const result = await window.axe.run({ include: ['.abmm-header'] }, { runOnly: { type: 'rule', values: ['color-contrast'] } });
		return result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ') + ' ' + n.failureSummary) }));
	});
	expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
}

async function checkMenu(page, path) {
	const errors = watchErrors(page);
	for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
		await page.setViewportSize(viewport);
		await page.goto(path);
		const header = page.locator('.abmm-header').first();
		await expect(header).toHaveClass(/abmmk-ui/);
		await contrast(page);
		// A narrow column (or a phone) shows the phone layout, whatever the window size.
		const phone = await header.locator('.abmm-nav__toggle').isVisible();
		if (phone) {
			await header.locator('.abmm-nav__toggle').click();
			await expect(header.locator('.abmm-nav__drawer')).toBeVisible();
		}
		const trigger = header.locator('[data-abmm-mega-trigger]').first();
		await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect(page.locator('#' + (await trigger.getAttribute('aria-controls')))).toBeVisible();
		await contrast(page);
		if (!phone) {
			// Hover text on the bar (on Bold the bar is the accent itself).
			await header.locator('.abmm-nav__list > .abmm-nav__item > .abmm-nav__link').last().hover();
			await contrast(page);
		}
	}
	expect(errors).toEqual([]);
}

for (const look of LOOKS) {
	for (const theme of THEMES) {
		test(`${look} ${theme}: opens and passes colour contrast`, async ({ page }) => {
			await checkMenu(page, `/?pagename=e2e-look-${look}-${theme}`);
			await expect(page.locator('.abmm-header').first()).toHaveAttribute('data-abmmk-look', look);
			await expect(page.locator('.abmm-header').first()).toHaveAttribute('data-abmmk-theme', theme);
		});
	}
}

for (const theme of ['light', 'dark']) {
	test(`bold with a light yellow accent (${theme}) gets dark text and passes colour contrast`, async ({ page }) => {
		await checkMenu(page, `/?pagename=e2e-look-bold-yellow-${theme}`);
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto(`/?pagename=e2e-look-bold-yellow-${theme}`);
		const header = page.locator('.abmm-header').first();
		expect(await header.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(0, 0, 0)');
	});
}

for (const look of ['glow', 'brutal', 'aura']) {
	for (const theme of ['light', 'dark']) {
		test(`${look} with a light yellow accent (${theme}) passes colour contrast`, async ({ page }) => {
			await checkMenu(page, `/?pagename=e2e-look-${look}-yellow-${theme}`);
			await expect(page.locator('.abmm-header').first()).toHaveAttribute('data-abmmk-look', look);
		});
	}
}

for (const [corners, radius] of [['round', '24px'], ['sharp', '0px']]) {
	test(`corners ${corners} round the open panel to ${radius} and pass colour contrast`, async ({ page }) => {
		await checkMenu(page, `/?pagename=e2e-corners-${corners}`);
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto(`/?pagename=e2e-corners-${corners}`);
		const header = page.locator('.abmm-header').first();
		await expect(header).toHaveAttribute('data-abmmk-corners', corners);
		// A theme with a narrow content column (Twenty Twenty-One) shows the phone layout even on a wide
		// window; Corners only rounds the desktop panel, so the radius is measured on the desktop bar.
		const phone = await header.locator('.abmm-nav__toggle').isVisible();
		test.skip(phone, 'This theme shows the phone layout here; the block-theme runs measure the desktop panel.');
		const trigger = header.locator('[data-abmm-mega-trigger]').first();
		await trigger.click();
		const panel = page.locator('#' + (await trigger.getAttribute('aria-controls'))).locator('.abmm-mega__inner').first();
		expect(await panel.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe(radius);
	});
}

// Kit 1.2.0: every Shadow and Font on every look. One browser is enough: these only set a shadow and a font.
for (const look of LOOKS) {
	for (const theme of ['light', 'dark']) {
		for (const [shadow, font] of [['none', 'serif'], ['soft', 'grotesk'], ['hard', 'mono']]) {
			test(`${look} ${theme} with shadow ${shadow} and font ${font} passes colour contrast`, async ({ page }, info) => {
				test.skip(info.project.name !== 'chromium', 'Chromium only.');
				await checkMenu(page, `/?pagename=e2e-style-${look}-${theme}-${shadow}`);
				const header = page.locator('.abmm-header').first();
				await expect(header).toHaveAttribute('data-abmmk-shadow', shadow);
				await expect(header).toHaveAttribute('data-abmm-font', font);
				expect(await header.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch({ none: /^(none|rgba\(0, 0, 0, 0\) 0px 0px 0px 0px)$/, soft: /8px 24px/, hard: /4px 4px 0px 0px/ }[shadow]);
				expect(await header.locator('.abmm-nav__link').first().evaluate((el) => getComputedStyle(el).fontFamily)).toMatch({ serif: /^ui-serif/, grotesk: /^"?Helvetica Neue/, mono: /^ui-monospace/ }[font]);
			});
		}
	}
}

test('a placement font beats the menu font, and the page keeps its own', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/?pagename=e2e-font-twice');
	await page.addStyleTag({ content: 'h2 { font-family: Papyrus !important; }' });
	// Only the two menus in the page: a classic theme also has one in its own menu area.
	const fonts = await page.evaluate(() => {
		const heading = document.body.appendChild(document.createElement('h2'));
		const font = (el) => getComputedStyle(el).fontFamily;
		const menus = [...document.querySelectorAll('.entry-content .abmm-header')];
		return { menus: menus.map((el) => font(el.querySelector('.abmm-nav__link'))), page: menus.length && font(menus[0].parentElement), heading: font(heading) };
	});
	expect(fonts.menus).toHaveLength(2);
	expect(fonts.menus[0]).toMatch(/^ui-monospace/);
	expect(fonts.page).not.toMatch(/^ui-monospace/);
	expect(fonts.menus[1]).toBe(fonts.page);
	expect(fonts.heading).toBe('Papyrus');
});

test('a see-through bar gets no shadow', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/?pagename=e2e-shadow-transparent');
	const header = page.locator('.abmm-header').first();
	await expect(header).toHaveAttribute('data-abmmk-shadow', 'hard');
	expect(await header.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
});

test.describe('auto theme', () => {
	test('follows a dark colour scheme, with only the dark logo', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'dark' });
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto('/?pagename=e2e-look-minimal-auto');
		const header = page.locator('.abmm-header').first();
		expect(await header.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(17, 17, 20)');
		// One brand link shows (on desktop it sits with the links), with one logo.
		await expect(header.locator('.abmm-nav__brand:visible')).toHaveCount(1);
		await expect(header.locator('.abmm-nav__brand:visible .abmm-logo--dark')).toBeVisible();
		await expect(header.locator('.abmm-nav__brand-logo.abmm-logo--light:visible')).toHaveCount(0);
	});

	test('follows a light colour scheme, with only the normal logo', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto('/?pagename=e2e-look-minimal-auto');
		const header = page.locator('.abmm-header').first();
		// One brand link shows (on desktop it sits with the links), with one logo.
		await expect(header.locator('.abmm-nav__brand:visible')).toHaveCount(1);
		await expect(header.locator('.abmm-nav__brand:visible .abmm-logo--light')).toBeVisible();
		await expect(header.locator('.abmm-nav__brand-logo.abmm-logo--dark:visible')).toHaveCount(0);
	});
});

for (const kind of ['dark', 'bold']) {
	test(`a see-through bar (${kind}) keeps its colour so its light text stays readable`, async ({ page }) => {
		await checkMenu(page, `/?pagename=e2e-transparent-${kind}`);
		const header = page.locator('.abmm-header').first();
		await expect(header).toHaveClass(/abmm-header--transparent/);
		expect(await header.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
	});
}

test('glass frosts the panel colours the owner picked', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/?pagename=e2e-glass-colors');
	const header = page.locator('.abmm-header').first();
	if (await header.locator('.abmm-nav__toggle').isVisible()) await header.locator('.abmm-nav__toggle').click();
	const trigger = header.locator('[data-abmm-mega-trigger]').first();
	await trigger.click();
	await expect(trigger).toHaveAttribute('aria-expanded', 'true');
	const tokens = await header.evaluate((el) => {
		const inner = el.querySelector('.abmm-mega__inner');
		const style = getComputedStyle(inner);
		return { panel: style.getPropertyValue('--abmm-panel-bg'), sidebar: style.getPropertyValue('--abmm-sidebar-bg') };
	});
	expect(tokens.panel.toLowerCase()).toContain('#ffe4e6');
	expect(tokens.sidebar.toLowerCase()).toContain('#fde68a');
});

test('a menu in an older style keeps its own colours', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/?pagename=e2e-older');
	const header = page.locator('.abmm-header').first();
	await expect(header).not.toHaveClass(/abmmk-ui|abmm-family/);
	// The bar and panel paint exactly the colours printed on the menu, so no family-look rule reaches them.
	const painted = await header.evaluate((el) => {
		const resolve = (value) => {
			const probe = document.createElement('span');
			probe.style.color = value;
			document.body.appendChild(probe);
			const rgb = getComputedStyle(probe).color;
			probe.remove();
			return rgb;
		};
		const panel = el.querySelector('.abmm-mega__inner');
		return {
			bar: getComputedStyle(el).backgroundColor,
			barToken: resolve(el.style.getPropertyValue('--abmm-header-bg').trim()),
			panelToken: el.style.getPropertyValue('--abmm-panel-bg').trim(),
			panelVar: panel ? getComputedStyle(panel).getPropertyValue('--abmm-panel-bg').trim() : '',
		};
	});
	expect(painted.bar).toBe(painted.barToken);
	expect(painted.panelVar).toBe(painted.panelToken);
	await contrast(page);
});
