// The kit's looks.php is the only list of looks: no copy of it in the plugin.
// (Older presets named "editorial" and "glass" are a different thing, allowed below.)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const roots = ['includes', 'admin', 'src', 'assets/js', 'ashbi-mega-menu.php'];
const allowed = [
	// The older "editorial" and "glass" presets, not family looks.
	/class-abmm-frontend\.php: .*array\( 'editorial', 'glass' \)/,
	/class-abmm-data\.php: .*'editorial' => array\(\s*$/,
];
const files = [];
const walk = (p) => {
	if (!fs.existsSync(p)) return;
	if (fs.statSync(p).isDirectory()) fs.readdirSync(p).forEach((f) => walk(path.join(p, f)));
	else if (/\.(php|js)$/.test(p)) files.push(p);
};
roots.forEach(walk);

const problems = [];
for (const file of files) {
	fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
		const where = `${path.basename(file)}: ${line}`;
		if (/['"]editorial['"]/.test(line) && !allowed.some((re) => re.test(where))) problems.push(`${file}:${i + 1}: ${line.trim()}`);
		if (/['"]minimal['"][^\n]*['"]glass['"]/.test(line)) problems.push(`${file}:${i + 1}: ${line.trim()}`);
	});
}
assert.deepEqual(problems, [], 'Hard-coded look lists:\n' + problems.join('\n'));

// The kit list ships in the release.
const kit = 'assets/ashbi-ui/looks.php';
assert.ok(fs.existsSync(kit), 'The built kit includes looks.php.');
assert.match(fs.readFileSync(kit, 'utf8'), /'ashbi-mega-menu'/, 'looks.php uses this plugin\'s text domain.');
const distignore = fs.existsSync('.distignore') ? fs.readFileSync('.distignore', 'utf8') : '';
assert.ok(!/ashbi-ui/.test(distignore), 'The kit folder is not left out of the release.');
assert.equal(fs.readFileSync('assets/ashbi-ui/VERSION', 'utf8').trim(), '1.1.0', 'The plugin ships kit 1.1.0.');

console.log('No hard-coded look lists; looks.php ships.');
