'use strict';

// "Use as my main menu" on the menu list: the shipped admin script with real jQuery.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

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

// Item 1: each card's controls name their menu for screen readers (translatable, and the name starts with the visible text).
const cardBox = list.slice(list.indexOf('<div class="abmm-main-menu" data-abmm-main-menu='), list.indexOf('<details class="abmm-menu-card__reveal">'));
for (const [control, label] of [
	['data-abmm-main-menu-set="<?php echo esc_attr( $id ); ?>"', 'Use as my main menu: “%s”'],
	['data-abmm-main-menu-undo', 'Undo: stop using “%s” as my main menu'],
	['class="abmm-main-menu-preview"', 'Preview on my site: “%s” (opens in a new tab)'],
]) {
	const line = cardBox.split('\n').find(text => text.includes(control)) || '';
	assert.ok(line, 'The card has ' + control);
	assert.ok(line.includes('aria-label="<?php echo esc_attr( sprintf( /* translators: ') && line.includes("__( '" + label + "', 'ashbi-mega-menu' ), $abmm_title ) ); ?>\""), control + ' is named "' + label + '" with the menu title.');
}

// Item 3: the problem notice's link target can take focus.
assert.ok(/id="abmm-menu-cards"[^>]*tabindex="-1"/.test(list), 'The menu cards can take focus from "Use another menu".');

// Item 4: both badges are in the markup so the script can switch them; the card says if it is placed elsewhere.
assert.ok(list.includes('data-abmm-placed-elsewhere=') && list.includes('data-abmm-placed') && list.includes('data-abmm-unplaced'), 'The Placed badge can be updated without a reload.');

// Card "b" is also placed in a page, so it stays Placed whatever the main menu is.
function card(id, title) {
	const elsewhere = id === 'b';
	return `<div class="abmm-menu-card" data-menu-id="${id}" data-abmm-placed-elsewhere="${elsewhere ? 1 : 0}">
		<span class="abmm-status abmm-status--ready" data-abmm-placed ${elsewhere ? '' : 'hidden'}>Placed</span>
		<span class="abmm-status abmm-status--neutral" data-abmm-unplaced ${elsewhere ? 'hidden' : ''}>No placement found</span>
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
	</div>`;
}

(async () => {
	// JSDOM cannot reload a page: count the attempts instead.
	let reloads = 0;
	const virtualConsole = new VirtualConsole();
	virtualConsole.on('jsdomError', error => {
		if (/Not implemented: navigation/.test(error.message)) reloads++;
		else console.error(error);
	});
	const dom = new JSDOM(`<body>
		<div id="abmm-list-status" tabindex="-1"></div>
		<div class="abmm-main-menu-notice"><a class="button" href="#abmm-menu-cards">Use another menu</a><button type="button" data-abmm-main-menu-clear>Clear</button></div>
		<section id="abmm-setup-guide"><button type="button" data-abmm-main-menu-set="a" data-abmm-main-menu-reload>Use as my main menu</button></section>
		<div id="abmm-menu-cards" tabindex="-1">${card('a', 'A')}${card('b', 'B')}</div>
	</body>`, { url: 'http://localhost/', runScripts: 'outside-only', virtualConsole });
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
		const placed = id => {
			const yes = !$(`[data-menu-id="${id}"] [data-abmm-placed]`).prop('hidden');
			assert.equal(yes, !!$(`[data-menu-id="${id}"] [data-abmm-unplaced]`).prop('hidden'), 'Exactly one placement badge shows on ' + id);
			return yes;
		};

		// Item 3: "Use another menu" moves focus to the menu cards.
		$('.abmm-main-menu-notice a[href="#abmm-menu-cards"]')[0].click();
		assert.equal(window.document.activeElement, $('#abmm-menu-cards')[0], '"Use another menu" moves focus to the menu cards.');
		assert.ok(!placed('a') && placed('b'), 'Before: only B is placed.');

		// Set A.
		$('[data-abmm-main-menu="a"] [data-abmm-main-menu-set]').trigger('click');
		assert.equal(requests.length, 1);
		assert.deepEqual({ action: requests[0].data.action, menu_id: requests[0].data.menu_id, nonce: requests[0].data.nonce }, { action: 'abmm_set_main_menu', menu_id: 'a', nonce: 'fixture' });
		assert.equal($('[data-abmm-main-menu="a"] [data-abmm-main-menu-set]').prop('disabled'), true, 'No double submit while saving.');
		requests[0].d.resolve({ success: true, data: { menu_id: 'a', active: true, reason: '', reason_text: '', target_label: '<b>the Header</b>' } });
		assert.ok(on('a') && !off('a'), 'A shows the Main menu badge and Undo.');
		assert.ok(!on('b') && off('b'), 'B still offers the button.');
		assert.equal($('.abmm-main-menu-notice').length, 0, 'A working main menu clears the "isn\'t showing" notice.');
		assert.equal($('[data-abmm-main-menu="a"] [data-abmm-main-menu-set]').prop('disabled'), false);
		assert.ok($('#abmm-list-status').text().length > 0 && $('#abmm-list-status b').length === 0, 'A status message is shown as plain text.');
		assert.equal(window.document.activeElement, $('[data-abmm-main-menu="a"] [data-abmm-main-menu-undo]')[0], 'Focus moves to Undo, which replaced the pressed button.');
		assert.ok(placed('a') && placed('b'), 'Item 4: A shows Placed as soon as it is the main menu.');

		// Set B: replaces A.
		$('[data-abmm-main-menu="b"] [data-abmm-main-menu-set]').trigger('click');
		requests[1].d.resolve({ success: true, data: { menu_id: 'b', active: true, reason: '', reason_text: '', target_label: 'x' } });
		assert.ok(!on('a') && off('a') && on('b'), 'Only one main menu at a time.');
		assert.ok(!placed('a') && placed('b'), 'Item 4: A is no longer Placed once B replaced it.');

		// An error changes nothing and says why.
		$('[data-abmm-main-menu="a"] [data-abmm-main-menu-set]').trigger('click');
		requests[2].d.resolve({ success: false, data: { message: 'Fix the checklist first: <img src=x onerror=alert(1)>' } });
		assert.ok(on('b') && off('a'), 'A refused switch changes nothing.');
		assert.equal($('#abmm-list-status').text(), 'Fix the checklist first: <img src=x onerror=alert(1)>');
		assert.equal($('img').length, 0, 'Server messages cannot create markup.');
		assert.ok($('#abmm-list-status').hasClass('is-error'));

		// A failed request also changes nothing.
		$('[data-abmm-main-menu="a"] [data-abmm-main-menu-set]').trigger('click');
		requests[3].d.reject({ responseJSON: { success: false, data: { message: 'Forbidden' } } });
		assert.ok(on('b') && off('a') && $('#abmm-list-status').text() === 'Forbidden');
		assert.equal($('[data-abmm-main-menu="a"] [data-abmm-main-menu-set]').prop('disabled'), false, 'The button works again after a failure.');

		// Undo.
		$('[data-abmm-main-menu="b"] [data-abmm-main-menu-undo]').trigger('click');
		assert.equal(requests[4].data.action, 'abmm_unset_main_menu');
		assert.equal(requests[4].data.nonce, 'fixture');
		requests[4].d.resolve({ success: true, data: { menu_id: '', active: false, reason: '', reason_text: '', target_label: 'x' } });
		assert.ok(off('a') && off('b') && !on('a') && !on('b'), 'Undo brings every button back.');
		assert.ok(!placed('a') && placed('b'), 'Item 4: after Undo, B stays Placed (it is in a page too).');
		$('[data-abmm-main-menu="b"] [data-abmm-main-menu-set]').trigger('click');
		requests[5].d.resolve({ success: true, data: { menu_id: 'b', active: true } });
		$('[data-abmm-main-menu="b"] [data-abmm-main-menu-undo]').trigger('click');
		requests[6].d.resolve({ success: true, data: { menu_id: '', active: false } });
		assert.ok(!placed('a') && placed('b'), 'Item 4: undoing a card placed elsewhere keeps its badge.');
		requests.splice(5, 2);

		// Item 2: the setup guide's button reloads the page; the message survives the reload.
		$('#abmm-setup-guide [data-abmm-main-menu-set]').trigger('click');
		requests[5].d.resolve({ success: true, data: { menu_id: 'a', active: true } });
		assert.equal(reloads, 1, 'The setup guide button reloads the page.');
		assert.equal(window.sessionStorage.getItem('abmm-main-menu-status'), 'Visitors now see this menu in your theme\'s main menu spot.', 'The success message is kept for the reloaded page.');
		window.sessionStorage.removeItem('abmm-main-menu-status');
		requests.splice(5, 1);
		$('[data-abmm-main-menu="a"] [data-abmm-main-menu-undo]').trigger('click');
		requests[5].d.resolve({ success: true, data: { menu_id: '', active: false } });
		requests.splice(5, 1);

		// The problem notice's Clear (a fresh page where the main menu isn't showing).
		$('body').prepend('<div class="abmm-main-menu-notice"><button type="button" data-abmm-main-menu-clear>Clear</button></div>');
		$('[data-abmm-main-menu-clear]').trigger('click');
		assert.equal(requests[5].data.action, 'abmm_unset_main_menu');
		requests[5].d.resolve({ success: true, data: { menu_id: '', active: false, reason: '', reason_text: '', target_label: '' } });
		assert.equal($('.abmm-main-menu-notice').length, 0, 'Clear removes the notice.');
	} finally {
		window.close();
	}
	// Item 2, after the reload: the message shows in the status area and takes focus, once.
	const reloaded = new JSDOM(`<body><div id="abmm-list-status" tabindex="-1"></div>${card('a', 'A')}</body>`, { url: 'http://localhost/', runScripts: 'outside-only' });
	try {
		const w = reloaded.window;
		w.sessionStorage.setItem('abmm-main-menu-status', 'Visitors now see this menu.');
		const $ = require('jquery')(w);
		w.jQuery = $;
		w.abmmAdmin = { ajaxUrl: '/ajax', nonce: 'fixture', strings: {} };
		w.eval(source);
		w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
		await new Promise(resolve => w.setTimeout(resolve, 20));
		assert.equal($('#abmm-list-status').text(), 'Visitors now see this menu.', 'After the reload the success message shows.');
		assert.ok($('#abmm-list-status').hasClass('is-visible') && !$('#abmm-list-status').hasClass('is-error'));
		assert.equal(w.document.activeElement, $('#abmm-list-status')[0], 'After the reload focus is on the message.');
		assert.equal(w.sessionStorage.getItem('abmm-main-menu-status'), null, 'The message shows once.');
	} finally {
		reloaded.window.close();
	}
	console.log('Main menu list controls: set, replace, refuse, fail, undo and clear passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
