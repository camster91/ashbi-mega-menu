// Translator comments must sit right before a statement, not inside a ternary branch.
// Newer WP-CLI `i18n make-pot` releases no longer attach a comment placed before a
// `? ...` or `: ...` branch to the string, so `npm run i18n:check` fails in CI.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const files = ['ashbi-mega-menu.php', 'uninstall.php'];
function walk(dir) {
	for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
		const rel = dir + '/' + entry.name;
		if (entry.isDirectory()) walk(rel);
		else if (rel.endsWith('.php')) files.push(rel);
	}
}
['admin', 'includes', 'src'].forEach(walk);

const problems = [];
for (const file of files) {
	const lines = fs.readFileSync(path.join(root, file), 'utf8').split('\n');
	lines.forEach((line, i) => {
		if (!/translators:/.test(line)) return;
		const next = (lines[i + 1] || '').trim();
		if (/^[?:]\s/.test(next)) problems.push(`${file}:${i + 2}`);
	});
}
assert.deepStrictEqual(problems, [], 'Translator comments inside a ternary branch:\n  ' + problems.join('\n  '));
console.log(`Translator comments: none inside a ternary branch in ${files.length} PHP files.`);
