#!/usr/bin/env node
// Retake the WordPress.org screenshots in .wordpress-org/ (captions: readme.txt == Screenshots ==).
//
// Starts a throwaway WordPress Playground site (no Docker), installs the built
// plugin, seeds made-up demo content (seed.php) and captures each screen with
// Playwright's Chromium on Twenty Twenty-Five.
//
//   npm ci && npm run build && npm run package
//   npx playwright install chromium
//   node scripts/screenshots/capture.js            # starts and stops Playground itself
//   node scripts/screenshots/capture.js --url=http://127.0.0.1:9400   # reuse a running seeded site
//
// Not part of the plugin ZIP: scripts/package.js only ships its allowlisted folders.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');
const outDir = path.join(root, '.wordpress-org');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const port = Number(args.port || 9471);
const only = args.only ? args.only.split(',') : null;

// The plugin as it ships: unpack the packaged ZIP so Playground sees exactly the release files.
function builtPlugin() {
	const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version;
	const zip = path.join(root, 'dist', `ashbi-mega-menu-${version}.zip`);
	if (!fs.existsSync(zip)) {
		throw new Error(`Missing ${path.relative(root, zip)}. Run npm run build && npm run package first.`);
	}
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abmm-shots-'));
	new (require('adm-zip'))(zip).extractAllTo(dir, true);
	return path.join(dir, 'ashbi-mega-menu');
}

function startPlayground() {
	const plugin = builtPlugin();
	const child = spawn('npx', [
		'--yes', '@wp-playground/cli@latest', 'server',
		`--port=${port}`,
		`--mount=${plugin}:/wordpress/wp-content/plugins/ashbi-mega-menu`,
		`--mount=${__dirname}:/abmm-shots`,
		`--blueprint=${path.join(__dirname, 'blueprint.json')}`,
		'--login',
	], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
	return new Promise((resolve, reject) => {
		let log = '';
		const timer = setTimeout(() => reject(new Error('Playground did not start in time:\n' + log)), 5 * 60 * 1000);
		const onData = (chunk) => {
			log += chunk;
			const match = log.match(/running on (http:\/\/[^\s]+)/);
			if (match) {
				clearTimeout(timer);
				resolve({ url: match[1].replace(/\/$/, ''), stop: () => { try { process.kill(-child.pid); } catch (e) {} } });
			}
		};
		child.stdout.on('data', onData);
		child.stderr.on('data', onData);
		child.on('exit', (code) => reject(new Error(`Playground exited (${code}):\n${log}`)));
	});
}

async function save(target, name, options = {}) {
	// Docs images live in docs/images/; WordPress.org ones in .wordpress-org/.
	const file = name.includes('/') ? path.join(root, name) : path.join(outDir, name);
	await target.screenshot({ path: file, animations: 'disabled', ...options });
	console.log(`${name}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
}

// Open a mega dropdown the way a visitor does and wait for it to settle.
async function openDropdown(page, label) {
	const trigger = page.locator('.abmm-header [data-abmm-mega-trigger]', { hasText: label }).first();
	await trigger.click();
	const panel = page.locator('#' + (await trigger.getAttribute('aria-controls')));
	await panel.waitFor({ state: 'visible' });
	await page.mouse.move(5, 700);
	await page.waitForTimeout(600);
}

const shots = {
	// 1. Menu dashboard with menu cards and tools.
	async 'screenshot-1.png'(browser, base) {
		const page = await desktop(browser, base, 1280, 860);
		await page.goto(base + '/wp-admin/admin.php?page=ashbi-mega-menu');
		await page.waitForLoadState('networkidle');
		await save(page, 'screenshot-1.png', { fullPage: true });
	},
	// 2. Menu editor with a live preview and the menu item list.
	async 'screenshot-2.png'(browser, base) {
		const page = await desktop(browser, base, 1440, 1040);
		await page.goto(base + '/wp-admin/admin.php?page=ashbi-mega-menu&edit=menu_main');
		await page.locator('#abmm-preview .abmm-nav').waitFor();
		await page.waitForLoadState('networkidle');
		await save(page, 'screenshot-2.png');
	},
	// 3. Design step: the four looks, theme and accent beside the live preview.
	async 'screenshot-3.png'(browser, base) {
		const page = await desktop(browser, base, 1440, 900);
		await page.goto(base + '/wp-admin/admin.php?page=ashbi-mega-menu&edit=menu_main');
		await page.locator('#abmm-preview .abmm-nav').waitFor();
		await page.locator('[data-abmm-workflow="design"]').click();
		await page.locator('#abmm-section-panel-design').waitFor();
		await page.waitForLoadState('networkidle');
		await save(page, 'screenshot-3.png');
	},
	// Docs (user guide, style-your-menu): the Design step with the look cards and the preview.
	async 'docs/images/15-design-presets.png'(browser, base) {
		const page = await desktop(browser, base, 1280, 800);
		await page.goto(base + '/wp-admin/admin.php?page=ashbi-mega-menu&edit=menu_main');
		await page.locator('#abmm-preview .abmm-nav').waitFor();
		await page.locator('[data-abmm-workflow="design"]').click();
		await page.locator('#abmm-section-panel-design').waitFor();
		await page.waitForLoadState('networkidle');
		await save(page, 'docs/images/15-design-presets.png', { clip: { x: 160, y: 32, width: 1120, height: 768 } });
	},
	// 4. Glass look on the site, Product dropdown open.
	async 'screenshot-4.png'(browser, base) {
		const page = await desktop(browser, base, 1280, 640);
		await page.goto(base + '/');
		await openDropdown(page, 'Product');
		await save(page, 'screenshot-4.png');
	},
	// 5. Editorial look, dark theme, Topics dropdown open.
	async 'screenshot-5.png'(browser, base) {
		const page = await desktop(browser, base, 1280, 640);
		await page.goto(base + '/journal/');
		await openDropdown(page, 'Topics');
		await save(page, 'screenshot-5.png');
	},
	// 6. Phone menu open, inside the Product section.
	async 'screenshot-6.png'(browser, base) {
		const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
		const page = await context.newPage();
		await page.goto(base + '/');
		await page.locator('.abmm-header .abmm-nav__toggle').first().click();
		await page.waitForTimeout(400);
		await page.locator('.abmm-header [data-abmm-mega-trigger]', { hasText: 'Product' }).first().click();
		await page.waitForTimeout(600);
		await save(page, 'screenshot-6.png');
	},
};

async function desktop(browser, base, width, height) {
	const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
	const page = await context.newPage();
	// Playground's --login signs in on the first request.
	await page.goto(base + '/wp-admin/');
	return page;
}

(async () => {
	const server = args.url ? { url: args.url.replace(/\/$/, ''), stop() {} } : await startPlayground();
	const browser = await chromium.launch();
	try {
		for (const [name, shot] of Object.entries(shots)) {
			if (!only || only.includes(name)) {
				await shot(browser, server.url);
			}
		}
	} finally {
		await browser.close();
		server.stop();
	}
})().catch((error) => {
	console.error(error);
	process.exit(1);
});
