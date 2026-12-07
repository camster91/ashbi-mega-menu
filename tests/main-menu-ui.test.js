'use strict';

// "Use as my main menu" on the menu list: the shipped admin script with real jQuery.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync('assets/js/admin.js', 'utf8');
const list = fs.readFileSync('admin/views/list.php', 'utf8');
const admin = fs.readFileSync('includes/class-abmm-admin.php', 'utf8');

// The server side is wired, and the copy matches the design.
assert.ok(admin.includes("add_action( 'wp_ajax_abmm_set_main_menu'"), 'Set action is registered.');
assert.ok(admin.includes("add_action( 'wp_ajax_abmm_unset_main_menu'"), 'Undo action is registered.');
for (const handler of ['ajax_set_main_menu', 'ajax_unset_main_menu']) {
	const body = admin.slice(admin.indexOf('public function ' + handler), admin.indexOf('public function ' + handler) + 600);
	assert.ok(body.includes("check_ajax_referer( 'abmm_admin', 'nonce' )") && body.includes('$this->verify_ajax()'), handler + ' checks the nonce and capability.');
}
assert.ok(list.includes('If you used “Use as my main menu”, press Undo.'), 'The roll-back promise mentions Undo.');
for (const copy of ['Use as my main menu', 'Preview on my site', 'Main menu', 'Undo', 'Use another menu', 'Clear']) {
	assert.ok(list.includes("'" + copy + "'"), 'The list has the "' + copy + '" control.');
}

function card(id, title) {
	return `<div class="abmm-menu-card" data-menu-id="${id}">
		<div class="abmm-main-menu" data-abmm-main-menu="${id}">
			<div class="abmm-main-menu__off">
				<button type="button" class="button" data-abmm-main-menu-set="${id}">Use as my main menu</button>
				<a class="abmm-main-menu-preview" href="https://example.test/?abmm_preview_main=${id}">Preview on my site</a>
			</div>
			<div class="abmm-main-menu__on" hidden>
				<span class="abmm-status abmm-status--main">Main menu</span>
				<button type="button" class="button button-small" data-abmm-main-menu-undo>Undo</button>
			</div>
		</div>
		<span class="abmm-placed" ${id === 'a' ? '' : 'hidden'}>${title}</span>
	</div>`;
}

(async () => {
	const dom = new JSDOM(`<body>
		<div id="abmm-list-status" tabindex="-1"></div>
		<div class="abmm-main-menu-notice"><button type="button" data-abmm-main-menu-clear>Clear</button></div>
		${card('a', 'A')}${card('b', 'B')}
	</body>`, { url: 'http://localhost/', runScripts: 'outside-only' });
	const { window } = dom;
	try {
		const $ = require('jquery')(window);
		window.jQuery = $;
		window.abmmAdmin = { ajaxUrl: '/ajax', nonce: 'fixture', strings: {} };
		const requests = [];
		$.post = (_, data) => { const d = $.Deferred(); requests.push({ data, d }); return d.promise(); };
		window.eval(source);
		window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
		await new Promise(resolve => window.setTimeout(resolve, 20));

		const on = id => !$(`[data-abmm-main-menu="${id}"] .abmm-main-menu__on`).prop('hidden');
		const off = id => !$(`[data-abmm-main-menu="${id}"] .abmm-main-menu__off`).prop('hidden');

		// Set A.
		$('[data-abmm-main-menu-set="a"]').trigger('click');
		assert.equal(requests.length, 1);
		assert.deepEqual({ action: requests[0].data.action, menu_id: requests[0].data.menu_id, nonce: requests[0].data.nonce }, { action: 'abmm_set_main_menu', menu_id: 'a', nonce: 'fixture' });
		assert.equal($('[data-abmm-main-menu-set="a"]').prop('disabled'), true, 'No double submit while saving.');
		requests[0].d.resolve({ success: true, data: { menu_id: 'a', active: true, reason: '', reason_text: '', target_label: '<b>the Header</b>' } });
		assert.ok(on('a') && !off('a'), 'A shows the Main menu badge and Undo.');
		assert.ok(!on('b') && off('b'), 'B still offers the button.');
		assert.equal($('.abmm-main-menu-notice').length, 0, 'A working main menu clears the "isn\'t showing" notice.');
		assert.equal($('[data-abmm-main-menu-set="a"]').prop('disabled'), false);
		assert.ok($('#abmm-list-status').text().length > 0 && $('#abmm-list-status b').length === 0, 'A status message is shown as plain text.');
		assert.equal(window.document.activeElement, $('[data-abmm-main-menu="a"] [data-abmm-main-menu-undo]')[0], 'Focus moves to Undo, which replaced the pressed button.');

		// Set B: replaces A.
		$('[data-abmm-main-menu-set="b"]').trigger('click');
		requests[1].d.resolve({ success: true, data: { menu_id: 'b', active: true, reason: '', reason_text: '', target_label: 'x' } });
		assert.ok(!on('a') && off('a') && on('b'), 'Only one main menu at a time.');

		// An error changes nothing and says why.
		$('[data-abmm-main-menu-set="a"]').trigger('click');
		requests[2].d.resolve({ success: false, data: { message: 'Fix the checklist first: <img src=x onerror=alert(1)>' } });
		assert.ok(on('b') && off('a'), 'A refused switch changes nothing.');
		assert.equal($('#abmm-list-status').text(), 'Fix the checklist first: <img src=x onerror=alert(1)>');
		assert.equal($('img').length, 0, 'Server messages cannot create markup.');
		assert.ok($('#abmm-list-status').hasClass('is-error'));

		// A failed request also changes nothing.
		$('[data-abmm-main-menu-set="a"]').trigger('click');
		requests[3].d.reject({ responseJSON: { success: false, data: { message: 'Forbidden' } } });
		assert.ok(on('b') && off('a') && $('#abmm-list-status').text() === 'Forbidden');
		assert.equal($('[data-abmm-main-menu-set="a"]').prop('disabled'), false, 'The button works again after a failure.');

		// Undo.
		$('[data-abmm-main-menu="b"] [data-abmm-main-menu-undo]').trigger('click');
		assert.equal(requests[4].data.action, 'abmm_unset_main_menu');
		assert.equal(requests[4].data.nonce, 'fixture');
		requests[4].d.resolve({ success: true, data: { menu_id: '', active: false, reason: '', reason_text: '', target_label: 'x' } });
		assert.ok(off('a') && off('b') && !on('a') && !on('b'), 'Undo brings every button back.');

		// The problem notice's Clear (a fresh page where the main menu isn't showing).
		$('body').prepend('<div class="abmm-main-menu-notice"><button type="button" data-abmm-main-menu-clear>Clear</button></div>');
		$('[data-abmm-main-menu-clear]').trigger('click');
		assert.equal(requests[5].data.action, 'abmm_unset_main_menu');
		requests[5].d.resolve({ success: true, data: { menu_id: '', active: false, reason: '', reason_text: '', target_label: '' } });
		assert.equal($('.abmm-main-menu-notice').length, 0, 'Clear removes the notice.');
	} finally {
		window.close();
	}
	console.log('Main menu list controls: set, replace, refuse, fail, undo and clear passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
