// Design tab: family looks (Look cards, Theme, Accent), "Older styles", colour
// fields that write to look_colors, and Classic menus. Shipped admin script,
// real jQuery and a disposable DOM.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const source = fs.readFileSync('assets/js/admin.js', 'utf8');
const builder = fs.readFileSync('admin/views/builder.php', 'utf8');
const looksCss = fs.readFileSync('assets/css/looks.css', 'utf8');

const LOOKS = ['minimal', 'editorial', 'bold', 'glass', 'glow', 'brutal', 'aura'];
const soft = { sidebar_bg: '#f6f3ee', active_bg: '#ffffff', panel_bg: '#fffdf9', header_bg: '#fffdf9', accent: '#b4532a', text_color: '#2c2420', nav_link_color: '#2c2420', nav_hover_color: '#b4532a', muted_color: '#6f625a', border_color: '#e9e1d7', cta_text: '#ffffff', shadow: 'soft', border_radius: 14 };
const icons = { icon_color: '#444444', icon_hover_color: '#b4532a', icon_active_color: '#b4532a', icon_background: '', icon_border_color: '' };
const COLOR_FIELDS = {
	sidebar_bg: 'abmm-sidebar-bg', active_bg: 'abmm-active-bg', panel_bg: 'abmm-panel-bg', header_bg: 'abmm-header-bg',
	text_color: 'abmm-text-color', nav_link_color: 'abmm-nav-link-color', nav_hover_color: 'abmm-nav-hover-color',
	muted_color: 'abmm-muted-color', border_color: 'abmm-border-color', cta_text: 'abmm-cta-text',
	icon_color: 'abmm-icon-color', icon_hover_color: 'abmm-icon-hover-color', icon_active_color: 'abmm-icon-active-color',
	icon_background: 'abmm-icon-background', icon_border_color: 'abmm-icon-border-color',
};

function olderMenu(extra = {}) {
	return { title: 'Demo', items: [{ id: 'home', label: 'Home', type: 'link', url: '/' }], cta: {}, settings: Object.assign({ preset: 'soft', look: '', theme: 'light', look_accent: '', look_colors: {} }, soft, icons, extra) };
}

// The Design-tab markup, as builder.php prints it for these settings.
function designPanel(s, classic) {
	const field = (key, id) => `<label class="abmm-field"><span>${key}</span><input type="text" class="abmm-color" id="${id}" value="${s[key] || ''}"><button type="button" class="button-link abmm-reset-look-color" data-abmm-reset-look-color="${key}" hidden>Reset to look</button></label>`;
	return `
	<div class="notice inline abmm-looks-classic-notice"${classic ? '' : ' hidden'}><p>Family looks aren't available for menus in Classic mode.</p></div>
	<div class="abmm-looks-controls"${classic ? ' hidden' : ''}>
		<div class="abmm-field abmm-looks" id="abmm-looks"><span>Look</span>
			${LOOKS.map((l) => `<button type="button" class="abmm-look-card" data-look="${l}" aria-pressed="${s.look === l}">${l}</button>`).join('')}
			<input type="hidden" id="abmm-look" value="${s.look || ''}">
		</div>
		<fieldset class="abmm-field abmm-theme-field" id="abmm-theme"${s.look ? '' : ' hidden'}><legend>Theme</legend>
			${['light', 'dark', 'auto'].map((t) => `<label><input type="radio" name="abmm-theme" value="${t}"${(s.theme || 'light') === t ? ' checked' : ''}>${t}</label>`).join('')}
		</fieldset>
		<fieldset class="abmm-field abmm-corners-field" id="abmm-corners"${s.look ? '' : ' hidden'}><legend>Corners</legend>
			${['', 'sharp', 'soft', 'round'].map((c) => `<label><input type="radio" name="abmm-corners" value="${c}"${(s.corners || '') === c ? ' checked' : ''}>${c || 'Look default'}</label>`).join('')}
		</fieldset>
		<fieldset class="abmm-field abmm-corners-field" id="abmm-look-shadow"${s.look ? '' : ' hidden'}><legend>Shadow</legend>
			${['', 'none', 'soft', 'hard'].map((c) => `<label><input type="radio" name="abmm-look-shadow" value="${c}"${(s.look_shadow || '') === c ? ' checked' : ''}>${c || 'Look default'}</label>`).join('')}
		</fieldset>
		<div class="abmm-field abmm-match" id="abmm-match"${s.look ? '' : ' hidden'}><button type="button" id="abmm-match-site">Match my site</button><p id="abmm-match-note" role="status"></p></div>
		<label class="abmm-field abmm-look-accent-field"${s.look ? '' : ' hidden'}><span>Accent</span><input type="text" id="abmm-look-accent" value="${s.look_accent || ''}"></label>
	</div>
	<details class="abmm-design-more abmm-older-styles"${s.look ? '' : ' open'}><summary>Older styles</summary>
		<p class="description abmm-older-notice"${s.look ? ' hidden' : ''}>Your menu uses an older style. Pick a look above to switch; you can switch back any time.</p>
		<div class="abmm-preset-grid" id="abmm-preset-grid">
			<button type="button" class="abmm-preset-card${s.preset === 'classic' ? ' is-active' : ''}" data-preset="classic" data-values='${JSON.stringify({ sidebar_bg: '#f8f9fa', active_bg: '#ffffff', panel_bg: '#ffffff', header_bg: '#ffffff', accent: '#1a73e8', text_color: '#1a1a1a', muted_color: '#5f6368', border_color: '#e8eaed', cta_text: '#ffffff', shadow: 'medium', border_radius: 12 })}'>Clean</button>
			<button type="button" class="abmm-preset-card${s.preset === 'soft' ? ' is-active' : ''}" data-preset="soft" data-values='${JSON.stringify(soft)}'>Soft</button>
			<button type="button" class="abmm-preset-card abmm-preset-card--custom" data-preset="custom">Custom</button>
		</div>
		<input type="hidden" id="abmm-preset" value="${s.preset}">
	</details>
	<select data-abmm-style-key="font_family_mode">${['', 'inherit', 'serif', 'grotesk', 'mono', 'custom'].map((v) => `<option value="${v}"${((s.style || {}).font_family_mode || '') === v ? ' selected' : ''}>${v}</option>`).join('')}</select>
	<div id="abmm-contrast-warning" hidden><ul></ul></div>
	${Object.entries(COLOR_FIELDS).map(([key, id]) => field(key, id)).join('')}
	<label class="abmm-field abmm-older-accent-field"><span>Accent color</span><input type="text" class="abmm-color" id="abmm-accent" value="${s.accent}"></label>
	<label class="abmm-field"><span>Corner radius</span><input type="number" id="abmm-border-radius" value="${s.border_radius}"></label>
	<label class="abmm-field"><span>Shadow</span><select id="abmm-shadow">${['none', 'soft', 'medium', 'strong'].map((v) => `<option value="${v}"${s.shadow === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
	${classic || s.classic_origin ? `<select id="abmm-render-mode"><option value="emm-classic"${classic ? ' selected' : ''}>Keep</option><option value=""${classic ? '' : ' selected'}>Ashbi</option></select>` : ''}`;
}

async function fixture(menuData, match) {
	const classic = menuData.settings.render_mode === 'emm-classic';
	const dom = new JSDOM(`<body><div class="abmm-builder-topbar"><button class="abmm-save-menu">Save</button><span class="abmm-save-status"></span></div>
	<div id="abmm-builder" data-menu-id="demo" data-menu-revision="revision-1"><aside id="abmm-builder-sidebar">
	<nav class="abmm-workflow-nav"><button data-abmm-workflow="content">content</button><button data-abmm-workflow="design">design</button></nav>
	<div class="abmm-builder-section-group" data-abmm-builder-section-panel="content"></div><div class="abmm-builder-section-group" data-abmm-builder-section-panel="design">${designPanel(menuData.settings, classic)}</div>
	<input id="abmm-menu-title" value="Demo"><div id="abmm-nav-items"></div><ul class="abmm-readiness-issues"></ul><div class="abmm-readiness-summary"></div></aside>
	<main class="abmm-builder__main"><div class="abmm-preview-shell" data-abmm-preview-viewport="desktop"><div id="abmm-preview"></div></div></main></div>
	<script id="abmm-menu-data" type="application/json">${JSON.stringify(menuData)}</script></body>`, { url: 'http://localhost/', runScripts: 'outside-only' });
	const { window } = dom;
	const $ = require('jquery')(window);
	window.jQuery = $;
	window.matchMedia = () => ({ matches: false });
	$.expr.pseudos.visible = (el) => !el.hidden && !el.closest('[hidden]');
	// Like the real picker: setting a colour reports a change.
	$.fn.wpColorPicker = function (arg) {
		if (arg && typeof arg === 'object') this.data('picker', arg).addClass('wp-color-picker');
		else if (arg === 'color') this.each(function () { const o = $(this).data('picker'); if (o && o.change) o.change(); });
		return this;
	};
	$.fn.sortable = function () { return this; };
	window.abmmAdmin = { ajaxUrl: '/ajax', nonce: 'test', strings: new Proxy({}, { get: (_, key) => String(key) }), icons: [], looks: LOOKS.map((l) => [l, l, '']), corners: [['', 'Look default', ''], ['sharp', 'Sharp', ''], ['soft', 'Soft', ''], ['round', 'Round', '']], shadows: [['', 'Look default', ''], ['none', 'None', ''], ['soft', 'Soft', ''], ['hard', 'Hard', '']], fontStacks: { serif: 'ui-serif, serif', grotesk: 'Arial, sans-serif', mono: 'ui-monospace, "SF Mono", monospace' }, match };
	const requests = [];
	$.post = (_, data) => { const d = $.Deferred(); requests.push({ data, d }); return d.promise(); };
	window.eval(source);
	window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
	await wait(window, 20);
	return { window, $, requests };
}

function wait(window, ms) { return new Promise((resolve) => window.setTimeout(resolve, ms)); }

function savedSettings($, requests) {
	$('.abmm-save-menu').trigger('click');
	const last = requests.filter((r) => r.data.action === 'abmm_save_menu').pop();
	assert.ok(last, 'a save request is sent');
	last.d.resolve({ success: true, data: { revision: 'r' + requests.length } });
	return JSON.parse(last.data.menu_data).settings;
}

// A user edit in a colour picker.
async function editColor(window, $, id, value) {
	await wait(window, 5);
	$('#' + id).val(value);
	$('#' + id).data('picker').change();
	await wait(window, 60);
}

const hiddenField = ($, id) => $('#' + id).closest('.abmm-field').prop('hidden') === true;

(async () => {
	// The builder view prints the controls and copy the script expects.
	for (const needle of ['id="abmm-look"', 'class="abmm-look-card', 'data-look=', 'aria-pressed=', 'name="abmm-theme"', 'id="abmm-look-accent"', 'abmm-older-styles', 'data-abmm-reset-look-color=', 'abmm-looks-classic-notice']) {
		assert.ok(builder.includes(needle), `builder.php prints ${needle}`);
	}
	for (const copy of ["'Look'", "'Theme'", "'Accent'", "'Older styles'", "'Light'", "'Dark'", "'Auto'", "'Your menu uses an older style. Pick a look above to switch; you can switch back any time.'", "'Family looks aren&#8217;t available for menus in Classic mode.'", "'Reset to look'"]) {
		assert.ok(builder.includes(copy) || builder.includes(copy.replace('&#8217;', "\\'")), `builder.php has the copy ${copy}`);
	}

	// An older-style menu opens on Older styles, with nothing in Look pressed.
	let { window, $, requests } = await fixture(olderMenu());
	assert.equal($('.abmm-look-card[aria-pressed="true"]').length, 0, 'No look is pressed on an older-style menu.');
	assert.equal($('.abmm-older-styles').prop('open'), true, 'Older styles is open.');
	assert.ok($('.abmm-preset-card[data-preset="soft"]').hasClass('is-active'), 'Its preset is selected.');
	assert.equal($('.abmm-older-notice').prop('hidden'), false, 'The older-style notice shows.');
	let saved = savedSettings($, requests);
	assert.equal(saved.look, '', 'Saving without changes keeps the older style.');
	assert.equal(saved.preset, 'soft', 'The preset is unchanged.');
	for (const key of Object.keys(COLOR_FIELDS)) assert.equal(saved[key] || '', olderMenu().settings[key] || '', `${key} is unchanged.`);

	// Picking Bold.
	$('.abmm-look-card[data-look="bold"]').trigger('click');
	await wait(window, 5);
	assert.equal($('#abmm-look').val(), 'bold', 'The look input holds bold.');
	assert.equal($('.abmm-look-card[data-look="bold"]').attr('aria-pressed'), 'true', 'Bold is pressed.');
	assert.equal($('.abmm-look-card[aria-pressed="true"]').length, 1, 'Only one look is pressed.');
	assert.equal($('.abmm-older-styles').prop('open'), true, 'Older styles is not closed by picking a look.');
	assert.equal($('#abmm-look-accent').val(), '#b4532a', 'The brand accent carries over to the look.');
	assert.ok(hiddenField($, 'abmm-border-radius') && hiddenField($, 'abmm-shadow'), 'The look owns corner radius and shadow, so those fields hide.');
	assert.equal($('#abmm-theme').prop('hidden'), false, 'Theme shows once a look is on.');
	assert.equal($('.abmm-older-notice').prop('hidden'), true, 'The older-style notice hides.');
	assert.equal($('#abmm-panel-bg').val(), '#ffffff', 'Colour fields show the look values.');
	saved = savedSettings($, requests);
	assert.equal(saved.look, 'bold');
	assert.equal(saved.look_accent, '#b4532a');
	assert.equal(saved.theme, 'light');
	assert.equal(saved.panel_bg, soft.panel_bg, 'The older panel colour is kept in storage.');
	assert.equal(saved.border_radius, soft.border_radius, 'The older corner radius is kept in storage.');
	assert.equal(saved.shadow, soft.shadow, 'The older shadow is kept in storage.');
	assert.deepEqual(saved.look_colors, {}, 'No look colours until one is changed.');

	// Theme: dark shows the dark values.
	$('input[name="abmm-theme"][value="dark"]').prop('checked', true).trigger('change');
	await wait(window, 5);
	assert.equal($('#abmm-panel-bg').val(), '#16161a', 'The dark theme shows dark panel colours.');
	assert.equal(savedSettings($, requests).theme, 'dark');

	// Editing a colour on a look writes look_colors and leaves the older value alone.
	await editColor(window, $, 'abmm-panel-bg', '#202020');
	saved = savedSettings($, requests);
	assert.deepEqual(saved.look_colors, { panel_bg: '#202020' }, 'The changed colour goes into look_colors.');
	assert.equal(saved.panel_bg, soft.panel_bg, 'The older panel colour is unchanged.');
	assert.equal(saved.preset, 'soft', 'The preset does not switch to Custom.');
	const $reset = $('[data-abmm-reset-look-color="panel_bg"]');
	assert.equal($reset.prop('hidden'), false, 'A changed colour gets "Reset to look".');
	$reset.trigger('click');
	await wait(window, 5);
	assert.equal($('#abmm-panel-bg').val(), '#16161a', 'Reset shows the look value again.');
	assert.equal($reset.prop('hidden'), true, 'The reset link hides again.');
	assert.deepEqual(savedSettings($, requests).look_colors, {}, 'Reset removes the colour from look_colors.');

	// The accent picker writes look_accent and never the older accent.
	await wait(window, 5);
	$('#abmm-look-accent').val('#ffd400').trigger('change');
	await wait(window, 5);
	saved = savedSettings($, requests);
	assert.equal(saved.look_accent, '#ffd400');
	assert.equal(saved.accent, soft.accent, 'The older accent is unchanged.');

	// Picking an older style switches back, with its colours exactly as before.
	$('.abmm-preset-card[data-preset="soft"]').trigger('click');
	await wait(window, 5);
	saved = savedSettings($, requests);
	assert.equal(saved.look, '', 'An older preset card turns the family look off.');
	assert.equal($('.abmm-look-card[aria-pressed="true"]').length, 0, 'No look is pressed after switching back.');
	assert.equal($('#abmm-panel-bg').val(), soft.panel_bg, 'The older colours show again.');
	assert.ok(!hiddenField($, 'abmm-border-radius'), 'Corner radius shows again.');
	for (const key of Object.keys(COLOR_FIELDS)) assert.equal(saved[key] || '', olderMenu().settings[key] || '', `${key} is back to the older value.`);

	// A family-look menu with a changed colour opens with it in place.
	({ window, $, requests } = await fixture(olderMenu({ look: 'glass', theme: 'light', look_accent: '#2457ff', look_colors: { text_color: '#111111' } })));
	assert.equal($('.abmm-look-card[data-look="glass"]').attr('aria-pressed'), 'true', 'The stored look is pressed.');
	assert.equal($('.abmm-older-styles').prop('open'), false, 'Older styles starts closed on a family-look menu.');
	assert.equal($('#abmm-text-color').val(), '#111111', 'A changed look colour shows.');
	assert.equal($('#abmm-panel-bg').val(), '#ffffff', 'Unchanged colours show the look values.');
	assert.equal($('[data-abmm-reset-look-color="text_color"]').prop('hidden'), false, 'The changed colour has its reset link.');
	assert.equal($('[data-abmm-reset-look-color="panel_bg"]').prop('hidden'), true, 'An unchanged colour has none.');
	saved = savedSettings($, requests);
	assert.deepEqual(saved.look_colors, { text_color: '#111111' }, 'Saving without changes keeps look_colors.');
	assert.equal(saved.text_color, olderMenu().settings.text_color, 'Saving without changes keeps the older colours.');

	// Classic menus: no family looks.
	({ window, $, requests } = await fixture(olderMenu({ render_mode: 'emm-classic' })));
	assert.equal($('.abmm-looks-controls').prop('hidden'), true, 'Look controls are hidden on a Classic menu.');
	assert.equal($('.abmm-looks-classic-notice').prop('hidden'), false, 'The Classic notice shows instead.');
	assert.equal(savedSettings($, requests).look, '', 'A Classic menu saves no look.');

	// A look menu switched to Classic keeps its stored older colours (Classic shows those).
	({ window, $, requests } = await fixture(olderMenu({ classic_origin: true, look: 'bold', look_accent: '#2457ff' })));
	assert.equal($('#abmm-panel-bg').val(), '#ffffff', 'The look colours show first.');
	$('#abmm-render-mode').val('emm-classic').trigger('change');
	await wait(window, 5);
	assert.equal($('#abmm-panel-bg').val(), soft.panel_bg, 'Classic shows the stored older colours.');
	saved = savedSettings($, requests);
	for (const key of Object.keys(COLOR_FIELDS)) assert.equal(saved[key] || '', olderMenu().settings[key] || '', `${key} stays as stored when switching to Classic.`);
	assert.equal(saved.border_radius, soft.border_radius, 'Corner radius stays as stored.');
	$('#abmm-render-mode').val('').trigger('change');
	await wait(window, 5);
	assert.equal($('#abmm-panel-bg').val(), '#ffffff', 'Back on Ashbi, the look colours show again.');
	saved = savedSettings($, requests);
	assert.equal(saved.look, 'bold', 'The look is still on.');
	assert.equal(saved.panel_bg, soft.panel_bg, 'The older colours are still as stored.');

	// Contrast hints on a look check the colours the site shows, not the stored older ones.
	({ window, $, requests } = await fixture(olderMenu({ look: 'minimal', look_accent: '#2457ff', text_color: '#eeeeee', muted_color: '#eeeeee' })));
	await wait(window, 5);
	savedSettings($, requests);
	await wait(window, 5);
	assert.equal($('#abmm-contrast-warning').prop('hidden'), true, 'Faint older colours behind a look give no hint.');
	await editColor(window, $, 'abmm-text-color', '#f4f4f4');
	await wait(window, 20);
	savedSettings($, requests);
	await wait(window, 5);
	assert.equal($('#abmm-contrast-warning').prop('hidden'), false, 'A faint look colour gets a hint.');
	assert.match($('#abmm-contrast-warning li').first().text(), /Panel text on the panel/);

	// WordPress's colour picker hides a <label> that wraps its input (and anything else in it,
	// such as "Reset to look"), so each colour field names its input with <label for>.
	const colourIds = [...builder.matchAll(/<input type="text"(?: class="abmm-color")? id="(abmm-[a-z-]+)"[^>]*(?:class="abmm-color"|data-default-color)/g)].map((m) => m[1]);
	const allColourIds = [...new Set([...colourIds, ...[...builder.matchAll(/class="abmm-color" id="(abmm-[a-z-]+)"/g)].map((m) => m[1]), 'abmm-look-accent'])];
	assert.ok(allColourIds.length >= 16, `Found the colour fields (${allColourIds.length}).`);
	for (const id of allColourIds) {
		const at = builder.indexOf(`id="${id}"`);
		const opening = builder.lastIndexOf('<label', at);
		const closing = builder.lastIndexOf('</label>', at);
		assert.ok(opening < closing, `#${id} is not wrapped in a <label>.`);
		assert.ok(builder.includes(`<label for="${id}">`), `#${id} has a <label for>.`);
	}

	// Every fixed look colour the editor shows is a value looks.css uses.
	const palettes = new window.Function('return this.ABMMLookPalettes')();
	assert.ok(palettes && palettes.light && palettes.dark, 'The look palettes are exposed for this check.');
	for (const theme of ['light', 'dark']) {
		for (const [key, value] of Object.entries(palettes[theme])) {
			if (/^#/.test(value)) assert.ok(looksCss.toLowerCase().includes(value.toLowerCase()), `${theme} ${key} ${value} is in looks.css.`);
		}
	}

	// ---- Kit 1.1.0: the shared look list and Corners ----
	assert.ok(builder.includes('abmmk_kit_looks()') && builder.includes('abmmk_kit_corners()'), 'builder.php reads the kit lists.');
	assert.ok(builder.includes('name="abmm-corners"') && builder.includes('id="abmm-corners"'), 'builder.php prints the Corners field.');
	assert.ok(!/'editorial'\s*=>/.test(builder), 'builder.php has no hard-coded look list.');
	assert.ok(!/\[\s*'minimal',\s*'editorial'/.test(source), 'admin.js has no hard-coded look list.');
	{
		// The preview's corner sizes match looks.css, so the builder shows what the site shows.
		const looksCss = fs.readFileSync(path.join(__dirname, '..', 'assets', 'css', 'looks.css'), 'utf8');
		const cssRadius = (sel) => Number((looksCss.match(new RegExp(sel.replace(/[[\]"=.]/g, '\\$&') + '\\s*\\{[^}]*--abmm-radius:\\s*(\\d+)px')) || [])[1]);
		const jsMap = (name) => JSON.parse(source.match(new RegExp('var ' + name + ' = (\\{[^}]*\\})'))[1].replace(/(\w+):/g, '"$1":'));
		const lookRadius = jsMap('LOOK_RADIUS');
		assert.equal(lookRadius.minimal, cssRadius('.abmm-family'), 'Minimal radius matches looks.css.');
		for (const look of LOOKS.filter((l) => l !== 'minimal')) assert.equal(lookRadius[look], cssRadius(`.abmm-family[data-abmmk-look="${look}"]`), `${look} radius matches looks.css.`);
		const cornersRadius = jsMap('CORNERS_RADIUS');
		for (const c of ['sharp', 'soft', 'round']) assert.equal(cornersRadius[c], cssRadius(`.abmm-family[data-abmmk-corners="${c}"]`), `${c} radius matches looks.css.`);
	}
	{
		const { window: w2, $: $2, requests: r2 } = await fixture(olderMenu());
		assert.equal($2('#abmm-corners').prop('hidden'), true, 'Corners hide on an older-style menu.');
		$2('.abmm-look-card[data-look="glow"]').trigger('click');
		await wait(w2, 20);
		assert.equal($2('#abmm-look').val(), 'glow', 'A new look can be picked.');
		assert.equal($2('#abmm-corners').prop('hidden'), false, 'Corners show once a look is on.');
		const previewRadius = () => (w2.document.querySelector('#abmm-preview [style*="--abmm-radius"]') || { getAttribute: () => '' }).getAttribute('style').match(/--abmm-radius:\s*([^;]+)/)?.[1];
		assert.equal(previewRadius(), '16px', 'The preview shows Glow\'s own corners, not the hidden older radius.');
		$2('input[name="abmm-corners"][value="round"]').prop('checked', true).trigger('change');
		await wait(w2, 20);
		assert.equal(previewRadius(), '24px', 'The preview shows Round corners before saving.');
		$2('input[name="abmm-corners"][value="sharp"]').prop('checked', true).trigger('change');
		await wait(w2, 20);
		assert.equal(previewRadius(), '0px', 'The preview shows Sharp corners before saving.');
		$2('input[name="abmm-corners"][value="round"]').prop('checked', true).trigger('change');
		await wait(w2, 20);
		const saved2 = savedSettings($2, r2);
		assert.equal(saved2.look, 'glow', 'The new look is saved.');
		assert.equal(saved2.corners, 'round', 'Corners are saved.');
		const { $: $5, requests: r5 } = await fixture(olderMenu({ look: 'swiss', corners: 'round' }));
		assert.equal($5('#abmm-look').val(), 'minimal', 'A look this version does not know opens as Minimal, like the site shows it.');
		const saved5 = savedSettings($5, r5);
		assert.equal(saved5.look, 'minimal', 'Saving keeps it a family look.');
		assert.equal(saved5.corners, 'round', 'And keeps its corners.');
		const { $: $3, requests: r3 } = await fixture(olderMenu({ look: 'brutal', corners: 'soft' }));
		assert.equal($3('input[name="abmm-corners"]:checked').val(), 'soft', 'Saved corners are shown.');
		assert.equal(savedSettings($3, r3).corners, 'soft', 'Saving without changes keeps the corners.');
		const { $: $4, requests: r4 } = await fixture(olderMenu());
		assert.ok(!savedSettings($4, r4).corners, 'An older-style menu saves no corners.');
	}

	// ---- Kit 1.2.0: Shadow, Font and Match my site ----
	for (const needle of ['id="abmm-look-shadow"', 'name="abmm-look-shadow"', 'abmmk_kit_shadows()', 'id="abmm-match-site"', 'role="status"', "'Match my site'"]) assert.ok(builder.includes(needle), `builder.php prints ${needle}`);
	const fontList = builder.slice(builder.indexOf('data-abmm-style-key="font_family_mode"')).split('</select>')[0];
	const fontOrder = ['value=""', 'value="inherit"', 'abmmk_kit_fonts()', 'value="custom"'].map((needle) => fontList.indexOf(needle));
	assert.ok(fontOrder[0] > 0 && fontOrder.every((at, i) => !i || at > fontOrder[i - 1]), 'The Font list: menu default, site font, the kit fonts, then custom.');
	{
		const { window: w, $: j, requests: rq } = await fixture(olderMenu());
		assert.equal(j('#abmm-look-shadow').prop('hidden'), true, 'Shadow hides on an older style.');
		assert.equal(j('#abmm-match').prop('hidden'), true, 'Match my site hides on an older style.');
		j('.abmm-look-card[data-look="glow"]').trigger('click');
		await wait(w, 20);
		assert.equal(j('#abmm-look-shadow').prop('hidden'), false, 'Shadow shows on a look.');
		assert.equal(j('#abmm-match').prop('hidden'), false, 'Match my site shows on a look.');
		const css = () => j('#abmm-preview-style').text();
		const pick = (v) => j(`input[name="abmm-look-shadow"][value="${v}"]`).prop('checked', true).trigger('change');
		assert.ok(!css().includes('box-shadow'), 'No chosen shadow, no preview rule.');
		pick('none');
		assert.ok(css().includes('box-shadow:0 0 #0000'), 'The preview drops the shadow.');
		pick('hard');
		await wait(w, 450);
		assert.ok(css().includes('box-shadow:4px 4px 0 var(--abmm-text)'), 'The preview shows Hard.');
		assert.match(css(), /\.abmm-header:not\(\.abmm-force-mobile\)[^{]*:not\(\.abmm-header--transparent\)[^{]*\{box-shadow:4px 4px 0 var\(--abmm-text\)\}/, 'The bar shows it too, unless it is see-through.');
		assert.match(css(), /\.abmm-nav__cta[^{]*\{box-shadow:2px 2px 0 var\(--abmm-text\)\}/, 'So does the button.');
		let got = savedSettings(j, rq);
		assert.equal(got.look_shadow, 'hard', 'Hard is saved.');
		assert.equal(got.shadow, soft.shadow, 'The older shadow is left alone.');
		j('.abmm-preset-card[data-preset="soft"]').trigger('click');
		await wait(w, 20);
		assert.equal(j('#abmm-look-shadow').prop('hidden'), true, 'An older style hides Shadow again.');
		assert.ok(!css().includes('box-shadow'), 'And drops the preview rule.');
		j('.abmm-look-card[data-look="aura"]').trigger('click');
		await wait(w, 20);
		assert.equal(savedSettings(j, rq).look_shadow, 'hard', 'Back on a look, the shadow is still there.');
		for (const [mode, stack] of [['mono', 'ui-monospace, "SF Mono", monospace'], ['serif', 'ui-serif, serif'], ['grotesk', 'Arial, sans-serif']]) {
			j('[data-abmm-style-key="font_family_mode"]').val(mode).trigger('change');
			assert.ok(css().startsWith(`#abmm-preview .abmm-header.abmm-header,#abmm-preview .abmm-header.abmm-header *{font-family:${stack}}`), `${mode} shows in the preview.`);
			assert.equal(savedSettings(j, rq).style.font_family_mode, mode, `${mode} is saved.`);
		}
		const { $: k, requests: rk } = await fixture(olderMenu({ look: 'glow', look_shadow: 'huge' }));
		assert.ok(!savedSettings(k, rk).look_shadow, 'An unknown shadow is dropped.');
	}
	{
		const start = olderMenu({ look: 'glow', theme: 'light', look_accent: '#123456', corners: 'round', look_shadow: 'soft', style: { font_family_mode: 'mono' } });
		const { window: w, $: j, requests: rq } = await fixture(start, { accent: '#c0392b', theme: 'dark', notice: 'Filled in.' });
		const before = rq.length;
		j('#abmm-match-site').trigger('click');
		await wait(w, 60);
		assert.equal(rq.filter((r) => r.data.action === 'abmm_save_menu').length, 0, 'Match my site saves nothing by itself.');
		assert.equal(j('#abmm-match-note').text(), 'Filled in.', 'It says what it did.');
		assert.equal(j('#abmm-look-accent').val(), '#c0392b', 'The accent field shows the new accent.');
		assert.equal(j('input[name="abmm-theme"]:checked').val(), 'dark', 'The theme is picked.');
		await wait(w, 450);
		let got = savedSettings(j, rq);
		assert.deepEqual([got.look, got.look_accent, got.theme, got.corners, got.look_shadow, got.style.font_family_mode], ['glow', '#c0392b', 'dark', 'round', 'soft', 'inherit'], 'Only what the theme gave changes, plus the site font.');
		const { window: w2, $: j2, requests: r2 } = await fixture(start, { notice: 'Nothing.' });
		j2('#abmm-match-site').trigger('click');
		await wait(w2, 60);
		got = savedSettings(j2, r2);
		assert.deepEqual([got.look_accent, got.theme, got.corners, got.style.font_family_mode], ['#123456', 'light', 'round', 'mono'], 'An empty match changes nothing.');
		assert.equal(j2('#abmm-match-note').text(), 'Nothing.');
	}

	console.log('Design tab family looks: older styles, look cards, theme, accent, look colours, reset and Classic passed.');
})().catch((error) => { console.error(error); process.exit(1); });
