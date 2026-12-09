'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { build } = require('../build.js');

function fresh() {
	return fs.mkdtempSync(path.join(os.tmpdir(), 'ashbi-kit-'));
}

test('build replaces every token with the plugin prefix', () => {
	const out = fresh();
	build('ashbpg', out, 'ashbi-portfolio-grid');
	for (const file of ['front.css', 'admin.css', 'studio.js']) {
		const text = fs.readFileSync(path.join(out, file), 'utf8');
		assert.ok(!text.includes('__P__'), file + ' still has __P__');
		assert.ok(!text.includes('__VERSION__'), file + ' still has __VERSION__');
		assert.ok(text.includes('ashbpg'), file + ' has no prefix');
	}
});

test('two prefixes produce copies that share no class names', () => {
	const a = fresh();
	const b = fresh();
	build('ashbpg', a, 'ashbi-portfolio-grid');
	build('ashbte', b, 'ashbi-testimonials');
	const classes = (dir) => new Set((fs.readFileSync(path.join(dir, 'front.css'), 'utf8').match(/\.[a-z][a-z0-9_-]*/g) || []).filter((c) => c.startsWith('.ash')));
	const overlap = [...classes(a)].filter((c) => classes(b).has(c));
	assert.deepStrictEqual(overlap, []);
});

test('front-end selectors stay inside :where() so themes win', () => {
	const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'front.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
	const rules = css.split('}').map((r) => r.split('{')[0].trim()).filter((s) => s && !s.startsWith('@') && !/^(from|to|\d+%)$/.test(s));
	for (const selector of rules) {
		for (const part of selector.split(/,(?![^(]*\))/)) {
			assert.match(part.trim(), /^:where\(/, 'Selector not wrapped in :where(): ' + part.trim());
		}
	}
});

test('front-end CSS never styles html, body or theme elements', () => {
	const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'front.css'), 'utf8');
	assert.doesNotMatch(css, /(^|[\s,}])(html|body|header|nav|footer)\s*[{,]/m);
});

test('bad prefixes are refused', () => {
	assert.throws(() => build('A', fresh(), 'x'));
	assert.throws(() => build('has-dash', fresh(), 'x'));
});

test('shortcode builder leaves out defaults and strips brackets and quotes', () => {
	const out = fresh();
	build('ashbpg', out, 'ashbi-portfolio-grid');
	const sandbox = { window: {}, document: {}, globalThis: {} };
	vm.runInNewContext(fs.readFileSync(path.join(out, 'studio.js'), 'utf8'), sandbox);
	const api = sandbox.window.ashbpgStudio;
	const fields = [
		{ key: 'layout', default: 'grid' },
		{ key: 'columns', default: '3' },
		{ key: 'heading', default: '' },
		{ key: 'filters', default: false, on: 'show', off: 'hide' }
	];
	assert.strictEqual(api.buildShortcode('ashbi_portfolio', fields, { layout: 'grid', columns: '3', heading: '', filters: false }), '[ashbi_portfolio]');
	assert.strictEqual(
		api.buildShortcode('ashbi_portfolio', fields, { layout: 'bento', columns: '4', heading: 'Our "best" [work]', filters: true }),
		'[ashbi_portfolio layout="bento" columns="4" heading="Our best work" filters="show"]'
	);
});

// ---- 1.0.1 -------------------------------------------------------------
const src = (file) => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('focus ring uses the text colour, never the light orange that fails on white', () => {
	const css = src('front.css');
	assert.doesNotMatch(css, /#ffb568/i);
	assert.match(css, /--__P__-focus:\s*currentColor/);
	// Pills and buttons sit on the accent, so their ring goes inside them, in their own text colour.
	assert.match(css, /:where\(\.__P__-pill, \.__P__-button\):focus-visible\s*\{[^}]*outline-offset:\s*-\d+px/);
});

test('Auto on a dark system keeps the Bold, Editorial and Glass cards', () => {
	const css = src('front.css');
	const dark = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'));
	for (const look of ['glass', 'bold', 'editorial']) {
		assert.match(dark, new RegExp(':where\\(\\.__P__-ui\\[data-__P__-theme="auto"\\]\\[data-__P__-look="' + look + '"\\]\\)'), 'Auto dark has no ' + look + ' rule');
	}
});

test('Editorial keeps its accent rule over each card', () => {
	const css = src('front.css');
	const card = css.indexOf(':where(.__P__-card) {');
	const rule = css.indexOf(':where(.__P__-ui[data-__P__-look="editorial"]) :where(.__P__-card) {');
	assert.ok(card >= 0 && rule > card, 'The Editorial border-top rule must come after the card border shorthand');
});

test('Studio phone and tablet previews use the preview width, not the screen width', () => {
	assert.match(src('admin.css'), /\.__P__-studio__host\s*\{[^}]*container-type:\s*inline-size/);
	const css = src('front.css');
	assert.match(css, /@container \(max-width: 640px\)\s*\{[^@]*--__P__-cols-now:\s*1/);
	assert.match(css, /@container \(max-width: 1024px\)\s*\{[^@]*--__P__-cols-now:\s*min\(var\(--__P__-cols\), 2\)/);
});

test('Studio announces a short status, not the whole preview', () => {
	const js = src('studio.js');
	assert.doesNotMatch(js, /aria-live/);
	assert.match(js, /self\.status\.textContent = self\.i18n\.updated \|\| 'Preview updated\.'/);
});

test('Glass keeps its near-white Canvas card, so grey text on it stays readable', () => {
	// A currentColor tint dropped Testimonials' muted text under 4.5:1 (caught by its axe test).
	assert.match(src('front.css'), /:where\(\.__P__-ui\[data-__P__-look="glass"\]\) \{\s*--__P__-card-bg: color-mix\(in srgb, Canvas 78%, transparent\)/);
});

// ---- 1.1.0: shared look list --------------------------------------------
const { execFileSync, spawnSync } = require('node:child_process');
const hasPhp = spawnSync('php', ['-v']).status === 0;

function runPhp(files, code) {
	const dir = fresh();
	const runner = path.join(dir, 'run.php');
	fs.writeFileSync(runner, "<?php\ndefine( 'ASHBI_KIT_TEST', true );\nfunction __( $t, $d = '' ) { return $t; }\n" +
		files.map((f) => 'require ' + JSON.stringify(f) + ";\n").join('') + code);
	return execFileSync('php', [runner], { encoding: 'utf8' });
}

test('build refuses to run without --domain', () => {
	assert.throws(() => build('ashbpg', fresh()), /--domain/);
	assert.throws(() => build('ashbpg', fresh(), 'Bad Domain'), /domain/i);
});

test('build writes VERSION 1.1.0', () => {
	const out = fresh();
	build('ashbpg', out, 'ashbi-portfolio-grid');
	assert.strictEqual(fs.readFileSync(path.join(out, 'VERSION'), 'utf8').trim(), '1.1.0');
});

test('looks.php lists seven looks and four corners in order, in the plugin text domain', () => {
	const out = fresh();
	build('ashbpg', out, 'ashbi-portfolio-grid');
	const php = fs.readFileSync(path.join(out, 'looks.php'), 'utf8');
	const keys = (php.match(/'([a-z]+)'\s*=>\s*array\(\s*'label'/g) || []).map((k) => k.match(/'([a-z]+)'/)[1]);
	assert.deepStrictEqual(keys, ['minimal', 'editorial', 'bold', 'glass', 'glow', 'brutal', 'aura']);
	for (const corner of ['sharp', 'soft', 'round']) assert.match(php, new RegExp("'" + corner + "'\\s*=>"), corner + ' missing');
	assert.doesNotMatch(php, /__P__|__VERSION__|__DOMAIN__/);
	const calls = php.match(/__\(\s*'[^']*',\s*'[^']*'\s*\)/g) || [];
	assert.ok(calls.length >= 18, 'expected translatable labels');
	for (const call of calls) assert.match(call, /'ashbi-portfolio-grid'\s*\)$/);
});

test('looks.php is valid PHP and sanitizes', { skip: !hasPhp }, () => {
	const out = fresh();
	build('ashbpg', out, 'ashbi-portfolio-grid');
	const file = path.join(out, 'looks.php');
	const result = runPhp([file, file], "echo json_encode( array( ashbpg_kit_sanitize_look( 'swiss' ), ashbpg_kit_sanitize_look( 'glow' ), ashbpg_kit_sanitize_look( 'x', '' ), ashbpg_kit_sanitize_look( array() ), ashbpg_kit_sanitize_corners( 'round' ), ashbpg_kit_sanitize_corners( array() ), ashbpg_kit_sanitize_corners( 'swiss' ), count( ashbpg_kit_options( 'looks' ) ), ashbpg_kit_options( 'corners' ), ashbpg_kit_options( 'looks' )[4] ) );");
	assert.deepStrictEqual(JSON.parse(result), ['minimal', 'glow', '', 'minimal', 'round', '', '', 7,
		[['', 'Look default', ''], ['sharp', 'Sharp', ''], ['soft', 'Soft', ''], ['round', 'Round', '']],
		['glow', 'Glow', 'Deep surfaces, soft light']]);
});

test('two plugins\' looks.php load side by side', { skip: !hasPhp }, () => {
	const a = fresh();
	const b = fresh();
	build('ashbpg', a, 'ashbi-portfolio-grid');
	build('ashbte', b, 'ashbi-testimonials');
	const result = runPhp([path.join(a, 'looks.php'), path.join(b, 'looks.php')], 'echo count( ashbpg_kit_looks() ) . "," . count( ashbte_kit_looks() );');
	assert.strictEqual(result, '7,7');
});
