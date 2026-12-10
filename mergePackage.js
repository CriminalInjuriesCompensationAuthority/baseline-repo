// Merges package-baseline.json (engines, scripts, devDependencies) into a repo's package.json.
// Only the keys listed in package-baseline.json are touched. Everything else is left as it is.
// No dependencies.

const fs = require('node:fs');
const path = require('node:path');

const baseline = require('./package-baseline.json');

const SECTIONS = ['engines', 'scripts', 'devDependencies'];

const detectIndent = (text) => text.match(/^([ \t]+)"/m)?.[1] ?? '    ';

// Returns { status: 'missing' | 'unchanged' | 'changed', changes: string[] }.
// Writes package.json unless dryRun is set. With noOverwrite, keys the repo already has are kept.
const mergePackage = (targetDir, { dryRun = false, noOverwrite = false } = {}) => {
	const file = path.join(targetDir, 'package.json');
	if (!fs.existsSync(file)) {
		return { status: 'missing', changes: [] };
	}

	const original = fs.readFileSync(file, 'utf8');
	const pkg = JSON.parse(original);
	const changes = [];

	for (const section of SECTIONS) {
		for (const [key, value] of Object.entries(baseline[section] ?? {})) {
			const current = pkg[section]?.[key];
			if (current === value || (current !== undefined && noOverwrite)) {
				continue;
			}
			pkg[section] ??= {};
			pkg[section][key] = value;
			changes.push(`${section}.${key}: ${current === undefined ? 'add' : `${current} -> ${value}`}`);
		}
	}

	if (changes.length === 0) {
		return { status: 'unchanged', changes };
	}

	if (pkg.devDependencies) {
		pkg.devDependencies = Object.fromEntries(
			Object.entries(pkg.devDependencies).sort(([a], [b]) => a.localeCompare(b))
		);
	}

	if (!dryRun) {
		const newline = original.endsWith('\n') ? '\n' : '';
		fs.writeFileSync(file, JSON.stringify(pkg, null, detectIndent(original)) + newline);
	}

	return { status: 'changed', changes };
};

module.exports = { mergePackage };
