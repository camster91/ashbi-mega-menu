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
			// The Font setting is the one exception: at zero specificity any theme's own heading font would win.
			if (part.trim().startsWith('.__P__-ui[data-__P__-font')) continue;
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
	fs.writeFileSync(runner, "<?php\ndefine( 'ABSPATH', __DIR__ );\nfunction __( $t, $d = '' ) { return $t; }\n" +
		files.map((f) => 'require ' + JSON.stringify(f) + ";\n").join('') + code);
	return execFileSync('php', [runner], { encoding: 'utf8' });
}

test('build refuses to run without --domain', () => {
	assert.throws(() => build('ashbpg', fresh()), /--domain/);
	assert.throws(() => build('ashbpg', fresh(), 'Bad Domain'), /domain/i);
});

test('build writes VERSION 1.2.0', () => {
	const out = fresh();
	build('ashbpg', out, 'ashbi-portfolio-grid');
	assert.strictEqual(fs.readFileSync(path.join(out, 'VERSION'), 'utf8').trim(), '1.2.0');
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

// ---- 1.1.0: Glow, Brutal, Aura and Corners ------------------------------
const NEW_LOOKS = ['glow', 'brutal', 'aura'];
const block = (css, head) => {
	const start = css.indexOf(head);
	if (start < 0) return '';
	let depth = 0;
	for (let i = css.indexOf('{', start); i < css.length; i++) {
		if (css[i] === '{') depth++;
		else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
	}
	return css.slice(start);
};

test('each new look has light, dark and auto rules', () => {
	const css = src('front.css');
	const dark = block(css, '@media (prefers-color-scheme: dark)');
	for (const look of NEW_LOOKS) {
		assert.ok(css.includes(':where(.__P__-ui[data-__P__-look="' + look + '"])'), look + ' light');
		assert.ok(css.includes(':where(.__P__-ui[data-__P__-theme="dark"][data-__P__-look="' + look + '"])'), look + ' dark');
		assert.ok(dark.includes(':where(.__P__-ui[data-__P__-theme="auto"][data-__P__-look="' + look + '"])'), look + ' auto');
	}
});

test('corners rules come after every look rule', () => {
	const css = src('front.css');
	const body = css.slice(0, css.indexOf('@media (prefers-reduced-motion: reduce)'));
	const firstCorners = body.indexOf('data-__P__-corners');
	assert.ok(firstCorners > 0, 'no corners rules before the guards');
	assert.ok(firstCorners > body.lastIndexOf('data-__P__-look='), 'a look rule follows the corners rules');
	for (const value of ['sharp', 'soft', 'round']) {
		assert.match(body, new RegExp(':where\\(\\.__P__-ui\\[data-__P__-corners="' + value + '"\\]\\)\\s*\\{[^}]*--__P__-card-radius'), value);
	}
	assert.match(body, /\[data-__P__-corners="sharp"\]\)\s*\{[^}]*--__P__-pill:\s*0/);
	assert.match(body, /\[data-__P__-corners="round"\]\)\s*\{[^}]*--__P__-card-radius:\s*24px[^}]*--__P__-pill:\s*999px/);
});

test('Brutal nudge is off under reduced motion', () => {
	const reduce = block(src('front.css'), '@media (prefers-reduced-motion: reduce)');
	assert.match(reduce, /data-__P__-look="brutal"[^{]*\{[^}]*transform:\s*none/);
});

test('forced colours drop the new looks\' shadows and gradients', () => {
	const forced = block(src('front.css'), '@media (forced-colors: active)');
	for (const look of NEW_LOOKS) assert.ok(forced.includes('data-__P__-look="' + look + '"'), look);
	assert.match(forced, /box-shadow:\s*none/);
	assert.match(forced, /background-image:\s*none/);
});

test('new looks never set fonts or text colour (except accent-ink on a fill)', () => {
	const css = src('front.css');
	const rules = css.match(/[^{}]*data-__P__-look="(glow|brutal|aura)"[^{]*\{[^}]*\}/g) || [];
	assert.ok(rules.length >= 9);
	for (const rule of rules) {
		assert.doesNotMatch(rule, /font-(family|size)/, rule);
		for (const m of rule.match(/(^|[;{\s])color:\s*[^;]+/g) || []) assert.match(m, /var\(--__P__-accent-ink\)/, rule);
	}
});

test('Aura\'s gradient lives in its own token, so card-bg stays a colour plugins can use', () => {
	const css = src('front.css');
	assert.match(css, /:where\(\.__P__-card\) \{[^}]*background-image:\s*var\(--__P__-card-image\)/);
	assert.match(css, /:where\(\.__P__-ui\) \{[^}]*--__P__-card-image:\s*none/);
	const aura = css.match(/:where\(\.__P__-ui\[data-__P__-look="aura"\]\) \{[^}]*\}/)[0];
	assert.doesNotMatch(aura.match(/--__P__-card-bg:[^;]*/)[0], /gradient/);
	assert.match(aura, /--__P__-card-image:\s*radial-gradient/);
});

test('Studio falls back to all seven looks', () => {
	const js = src('studio.js');
	for (const look of ['minimal', 'editorial', 'bold', 'glass', 'glow', 'brutal', 'aura']) assert.match(js, new RegExp("\\['" + look + "', '"));
});

test('Brutal\'s chosen pill keeps a visible outline and shadow on the accent fill', () => {
	const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'front.css'), 'utf8');
	const rule = css.match(/:where\(\.__P__-ui\[data-__P__-look="brutal"\]\) :where\(\.__P__-pill\[aria-pressed="true"\], \.__P__-pill\.is-active\) \{([^}]*)\}/);
	assert.ok(rule, 'Brutal has a chosen-pill rule');
	// currentColor there is the accent ink (white on cobalt), which vanishes on a light page.
	assert.doesNotMatch(rule[1], /currentColor/);
	assert.match(rule[1], /border-color:\s*CanvasText/);
	assert.match(rule[1], /box-shadow:\s*2px 2px 0 CanvasText/);
});

test('Glow, Brutal and Aura paint Canvas-based cards, so their card text is CanvasText', () => {
	const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'front.css'), 'utf8');
	for (const look of ['glow', 'brutal', 'aura']) {
		const block = css.match(new RegExp(':where\\(\\.__P__-ui\\[data-__P__-look="' + look + '"\\]\\) \\{([^}]*)\\}'));
		assert.ok(block, look + ' has a light block');
		assert.match(block[1], /--__P__-card-ink:\s*CanvasText/, look + ' card ink follows its Canvas card, not a dark theme\'s light text');
	}
});

test('looks.php uses the plain ABSPATH guard Plugin Check recognises', () => {
	const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'looks.php'), 'utf8');
	assert.match(src, /\nif \( ! defined\( 'ABSPATH' \) \) \{\n\texit;\n\}/);
	assert.doesNotMatch(src, /ASHBI_KIT_TEST/, 'a second condition hides the guard from Plugin Check');
});

test('Brutal and Aura pills sit on Canvas, so their text is CanvasText (a dark page\'s light text would vanish)', () => {
	const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'front.css'), 'utf8');
	const pill = css.match(/\n:where\(\.__P__-pill\) \{([^}]*)\}/);
	assert.ok(pill, 'the pill rule');
	assert.match(pill[1], /color:\s*var\(--__P__-pill-ink, inherit\)/);
	for (const look of ['brutal', 'aura']) {
		const block = css.match(new RegExp(':where\\(\\.__P__-ui\\[data-__P__-look="' + look + '"\\]\\) \\{([^}]*)\\}'));
		assert.match(block[1], /--__P__-pill-ink:\s*CanvasText/, look);
	}
});

// ---- 1.2.0: Shadow, Font and Match my site ------------------------------
const kitPhp = (code) => {
	const out = fresh();
	build('abmmk', out, 'ashbi-mega-menu');
	return JSON.parse(runPhp([path.join(out, 'looks.php')], 'echo json_encode( ' + code + ' );'));
};

test('looks.php lists shadows and fonts in order', { skip: !hasPhp }, () => {
	assert.deepStrictEqual(kitPhp('array( array_keys( abmmk_kit_shadows() ), array_keys( abmmk_kit_fonts() ) )'),
		[['', 'none', 'soft', 'hard'], ['', 'serif', 'grotesk', 'mono']]);
	assert.deepStrictEqual(kitPhp("array( abmmk_kit_options( 'shadows' )[0], abmmk_kit_options( 'fonts' )[0], count( abmmk_kit_options( 'looks' ) ) )"),
		[['', 'Look default', ''], ['', 'Match theme', ''], 7]);
	assert.deepStrictEqual(kitPhp("abmmk_kit_placement_options( 'fonts', 'X' )"),
		[['', 'X', ''], ['theme', 'Theme font', ''], ['serif', 'Serif', ''], ['grotesk', 'Grotesk', ''], ['mono', 'Mono', '']]);
	assert.deepStrictEqual(kitPhp("abmmk_kit_placement_options( 'shadows', 'X' )"),
		[['', 'X', ''], ['look', "Look's own shadow", ''], ['none', 'None', ''], ['soft', 'Soft', ''], ['hard', 'Hard', '']]);
});

test('sanitizes shadow and font', { skip: !hasPhp }, () => {
	assert.deepStrictEqual(kitPhp("array_map( 'abmmk_kit_sanitize_shadow', array( 'hard', 'none', 'look', 'huge', array(), null ) )"), ['hard', 'none', '', '', '', '']);
	assert.deepStrictEqual(kitPhp("array_map( 'abmmk_kit_sanitize_font', array( 'mono', 'serif', 'theme', 'comic', array(), null ) )"), ['mono', 'serif', '', '', '', '']);
});

test('resolve lets a placement override its parent', { skip: !hasPhp }, () => {
	for (const [args, want] of [
		["'fonts', '', 'mono'", 'mono'], ["'fonts', 'theme', 'mono'", ''], ["'fonts', 'serif', 'mono'", 'serif'], ["'fonts', 'comic', 'mono'", 'mono'],
		["'fonts', 'look', 'mono'", 'mono'], ["'fonts', array(), 'mono'", 'mono'], ["'fonts', 'theme'", ''], ["'fonts', '', 'comic'", ''],
		["'shadows', 'look', 'hard'", ''], ["'shadows', 'theme', 'hard'", 'hard'], ["'shadows', 'none', 'hard'", 'none'],
	]) assert.strictEqual(kitPhp('abmmk_kit_resolve( ' + args + ' )'), want, args);
});

test('font stacks are system fonts, and unknown fonts have none', { skip: !hasPhp }, () => {
	assert.deepStrictEqual(kitPhp("array_map( 'abmmk_kit_font_stack', array( 'serif', 'grotesk', 'mono', '', 'nope' ) )"), [
		'ui-serif, Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif',
		'"Helvetica Neue", Helvetica, Arial, "Nimbus Sans", "Liberation Sans", sans-serif',
		'ui-monospace, "SF Mono", "Cascadia Code", Menlo, Consolas, "Liberation Mono", monospace', '', '']);
});

test('site match reads the theme, and only the theme', { skip: !hasPhp }, () => {
	const pal = (colors, origin = 'theme') => ({ color: { palette: { [origin]: colors } } });
	const brand = [{ slug: 'brand', color: '#C0392B' }];
	const button = (background, radius) => ({ elements: { button: { color: background === undefined ? {} : { background }, border: radius === undefined ? {} : { radius } } } });
	const withLink = (background, link) => { const s = button(background); s.elements.link = { color: { text: link } }; return s; };
	const run = (settings, styles) => {
		const arg = (v) => "json_decode( '" + JSON.stringify(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "', true )";
		return kitPhp('abmmk_kit_site_match_from( ' + arg(settings) + ', ' + arg(styles) + ' )');
	};
	const base = { font: '' };
	const full = button('var:preset|color|brand', '6px');
	full.color = { background: '#111111' };
	assert.deepStrictEqual(run(pal(brand), full), { ...base, found: ['accent', 'corners', 'theme'], accent: '#c0392b', corners: 'soft', theme: 'dark' });
	assert.strictEqual(run(pal(brand), button('var(--wp--preset--color--brand)')).accent, '#c0392b');
	assert.strictEqual(run({ color: { palette: { theme: brand, custom: [{ slug: 'brand', color: '#00aa00' }] } } }, button('var:preset|color|brand')).accent, '#00aa00', 'the person\'s own palette wins');
	assert.deepStrictEqual(run(pal([{ slug: 'primary', color: '#abc' }]), {}), { ...base, found: ['accent'], accent: '#aabbcc' }, 'classic theme palette');
	assert.strictEqual(run(pal([{ slug: 'secondary', color: '#111122' }, { slug: 'accent', color: '#333344' }]), {}).accent, '#333344', 'accent before secondary');
	assert.strictEqual(run(pal([{ slug: 'vivid-teal', color: '#008080' }]), {}).accent, '#008080');

	// WordPress's own button grey and palette are not the theme's.
	assert.deepStrictEqual(run(pal([{ slug: 'vivid-red', color: '#cf2e2e' }], 'default'), button('#32373c')), { ...base, found: [] });
	assert.strictEqual(run({}, withLink('#32373C', '#0055aa')).accent, '#0055aa');
	assert.strictEqual(run({}, withLink('linear-gradient(red,blue)', '#0055aa')).accent, '#0055aa', 'gradients are skipped');
	for (const bad of ['rgb(1,2,3)', 'currentColor', '#12345', '#11223344', 'var:preset|color|missing', ['#fff'], 5]) assert.ok(!('accent' in run({}, button(bad))), JSON.stringify(bad));

	for (const [radius, want] of [['0', 'sharp'], ['0px', 'sharp'], [0, 'sharp'], ['0%', 'sharp'], ['1px', 'soft'], ['10px', 'soft'], [8, 'soft'], ['14px', 'round'], ['50%', 'round'], ['9999px', 'round'], [{ topLeft: '20px' }, 'round'],
		['12px', undefined], ['1em', undefined], ['var:preset|x', undefined], ['', undefined], [{}, undefined], ['-4px', undefined]]) {
		assert.strictEqual(run({}, button(undefined, radius)).corners, want, JSON.stringify(radius));
	}
	assert.strictEqual(run({}, { color: { background: '#ffffff' } }).theme, 'light');
	assert.ok(!('theme' in run({}, { color: { background: 'linear-gradient(red,blue)' } })));
	assert.deepStrictEqual(run({ color: { palette: null } }, { elements: 'x', color: 'y' }), { ...base, found: [] }, 'bad shapes');
	assert.deepStrictEqual(run({ color: { palette: { theme: ['x', { slug: 5 }, { slug: 'primary' }] } } }, { elements: { button: 'x', link: [] } }), { ...base, found: [] }, 'bad palette rows');
});

test('site match notice names only the fields this screen has', { skip: !hasPhp }, () => {
	const out = fresh();
	build('abmmk', out, 'ashbi-mega-menu');
	const notice = (found, fields, next) => runPhp([path.join(out, 'looks.php')],
		"function wp_sprintf( $f, $v ) { return str_replace( '%l', implode( ' and ', $v ), $f ); }\necho abmmk_kit_site_match_notice( array( 'found' => json_decode( '" + JSON.stringify(found) + "' ) ), json_decode( '" + JSON.stringify(fields) + "' )" + (next ? ", '" + next + "'" : '') + ' );');
	assert.strictEqual(notice(['accent', 'corners'], ['accent', 'corners', 'theme']), 'Filled in accent and corners from your theme. Save to keep them.');
	assert.strictEqual(notice(['accent', 'theme'], ['corners', 'theme'], 'copy'), 'Filled in light or dark from your theme. Copy the shortcode to use them.');
	assert.strictEqual(notice(['accent'], ['corners', 'theme']), "Your theme doesn't share its colours with WordPress, so nothing was filled in.");
});

test('Studio match fills known fields once and changes nothing else', () => {
	const matches = (node, sel) => sel === 'input[type="color"]' ? node.tag === 'input' && node.attrs.type === 'color' : sel.slice(1, -1) in node.attrs;
	const make = (tag) => ({
		tag, attrs: {}, children: [], listeners: {}, textContent: '', value: '',
		classList: { add() {}, remove() {}, toggle() {} },
		setAttribute(k, v) { this.attrs[k] = v; if (k === 'value') this.value = v; },
		getAttribute(k) { return this.attrs[k]; }, removeAttribute(k) { delete this.attrs[k]; },
		addEventListener(k, fn) { this.listeners[k] = fn; },
		appendChild(c) { this.children.push(c); return c; },
		all() { return this.children.flatMap((c) => (c.all ? [c, ...c.all()] : [])); },
		querySelectorAll(sel) { return this.all().filter((n) => matches(n, sel)); },
	});
	let timers = 0;
	const sandbox = { window: {}, document: { createElement: make, createTextNode: (t) => ({ text: t }) }, setTimeout: () => ++timers, clearTimeout() {} };
	const out = fresh();
	build('ashbpg', out, 'ashbi-portfolio-grid');
	vm.runInNewContext(fs.readFileSync(path.join(out, 'studio.js'), 'utf8'), sandbox);
	const root = make('div');
	const fields = [
		{ key: 'look', type: 'preset', label: 'Look', default: 'minimal' },
		{ key: 'accent', type: 'swatch', label: 'Accent', default: '#2457ff' },
		{ key: 'theme', type: 'seg', label: 'Theme', default: 'light', options: [['light', 'Light'], ['dark', 'Dark']] },
	];
	const studio = sandbox.window.ashbpgStudio.init(root, { shortcode: 'x', fields, preview: { url: 'u', action: 'a', nonce: 'n' }, match: { label: 'Match my site', values: { accent: '#c0392b', theme: 'dark', bogus: '1' }, notice: 'Filled in.' } });
	const button = root.all().find((n) => /ashbpg-studio__match(\s|$)/.test(n.attrs.class || ''));
	assert.ok(button && button.attrs.type === 'button', 'no Match button');
	timers = 0;
	button.listeners.click();
	assert.strictEqual(studio.state.accent, '#c0392b');
	assert.strictEqual(studio.state.theme, 'dark');
	assert.strictEqual(studio.state.look, 'minimal');
	assert.ok(!('bogus' in studio.state));
	assert.strictEqual(timers, 1, 'one preview request');
	assert.strictEqual(root.querySelectorAll('input[type="color"]')[0].value, '#c0392b', 'the colour picker shows the new accent');
	const note = root.all().find((n) => n.attrs.class === 'ashbpg-studio__match-note');
	assert.strictEqual(note.attrs.role, 'status');
	assert.strictEqual(note.textContent, 'Filled in.');

	const plain = make('div');
	sandbox.window.ashbpgStudio.init(plain, { shortcode: 'x', fields });
	assert.ok(!plain.all().some((n) => /__match/.test(n.attrs.class || '')), 'no button without config');
});

test('shadow rules come after the looks and before corners', () => {
	const css = src('front.css');
	for (const value of ['none', 'soft', 'hard']) {
		const at = css.indexOf(':where(.__P__-ui[data-__P__-shadow="' + value + '"]) {');
		assert.ok(at > css.indexOf(':where(.__P__-ui[data-__P__-theme="dark"][data-__P__-look="aura"])'), value + ' after the looks');
		assert.ok(at > css.indexOf('.__P__-pill[aria-pressed="true"]'), value + ' after the pills');
		assert.ok(at < css.indexOf('data-__P__-corners='), value + ' before corners');
	}
	assert.match(css, /\[data-__P__-theme="dark"\]\[data-__P__-shadow="soft"\]\)\s*\{[^}]*0 8px 24px rgb\(0 0 0 \/ 0\.45\)/);
	assert.match(css, /@media \(prefers-color-scheme: dark\) \{\s*:where\(\.__P__-ui\[data-__P__-theme="auto"\]\[data-__P__-shadow="soft"\]\)/);
});

test('shadow none is safe inside a shadow list', () => {
	assert.match(src('front.css'), /\[data-__P__-shadow="none"\]\)\s*\{[^}]*--__P__-card-shadow:\s*0 0 #0000/);
});

test('hard shadow on Bold uses the page ink, not Bold\'s own light text', () => {
	assert.match(src('front.css'), /\[data-__P__-look="bold"\]\[data-__P__-shadow="hard"\]\)\s*\{[^}]*4px 4px 0 CanvasText/);
});

test('Editorial gets room around its text when it has a shadow', () => {
	const css = src('front.css');
	const rule = css.match(/:where\(\.__P__-ui\[data-__P__-look="editorial"\]\[data-__P__-shadow="soft"\], \.__P__-ui\[data-__P__-look="editorial"\]\[data-__P__-shadow="hard"\]\)\s*\{[^}]*--__P__-card-pad: var\(--__P__-pad\)/);
	assert.ok(rule && rule.index > css.indexOf('--__P__-card-pad: 18px 0 0'));
});

test('Brutal does not nudge without its hard shadow', () => {
	assert.match(src('front.css'), /:where\(\.__P__-ui\[data-__P__-look="brutal"\]\[data-__P__-shadow="none"\], \.__P__-ui\[data-__P__-look="brutal"\]\[data-__P__-shadow="soft"\]\) :where\(\.__P__-pill:hover, \.__P__-pill:focus-visible\)\s*\{[^}]*transform:\s*none/);
});

test('forced colours drop chosen shadows', () => {
	assert.match(block(src('front.css'), '@media (forced-colors: active)'), /data-__P__-shadow\][^{]*\{[^}]*box-shadow:\s*none/);
});

test('font rules reach headings and controls, only inside the plugin', () => {
	const rule = src('front.css').match(/([^{}]*)\{\s*font-family: var\(--__P__-font\);\s*\}/);
	assert.ok(rule, 'no font rule');
	const selector = rule[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
	for (const part of selector.split(/,(?![^(]*\))/)) assert.match(part.trim(), /^\.__P__-ui\[data-__P__-font\]/);
	for (const tag of ['h1', 'h2', 'h6', 'p', 'blockquote', 'cite', 'button', 'input', 'select', 'textarea', 'a', 'th', 'td', 'li', 'label', 'legend']) assert.match(selector, new RegExp('[(\\s]' + tag + '[,)]'), tag);
});

test('font stacks in front.css match looks.php', () => {
	for (const font of ['serif', 'grotesk', 'mono']) {
		const stack = src('looks.php').match(new RegExp("'" + font + "'\\s*=> '([^']+serif|[^']+monospace)'"))[1];
		assert.ok(src('front.css').includes(':where(.__P__-ui[data-__P__-font="' + font + '"]) {\n\t--__P__-font: ' + stack + ';'), font);
	}
});
