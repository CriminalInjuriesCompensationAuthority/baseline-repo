#!/usr/bin/env node
// Copies ./files into a target repo, filling in {{REPO}}, {{ORG}}, {{YEAR}} and {{OWNERS}}.
// Existing files are overwritten unless --no-overwrite is passed. No dependencies.
//
// Usage: node copy.js <targetDir> [--org <org>] [--repo <name>] [--owners "<@a @b>"] [--no-overwrite] [--dry-run]

const fs = require('node:fs');
const path = require('node:path');
const { mergePackage } = require('./mergePackage');

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
	const i = args.indexOf(`--${name}`);
	return i === -1 ? undefined : args[i + 1];
};

const target = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!target) {
	console.error('Usage: node copy.js <targetDir> [--org <org>] [--repo <name>] [--owners "<@a @b>"] [--no-overwrite] [--dry-run]');
	process.exit(1);
}

const targetDir = path.resolve(target);
const values = {
	REPO: option('repo') ?? path.basename(targetDir),
	ORG: option('org') ?? 'CriminalInjuriesCompensationAuthority',
	YEAR: String(new Date().getFullYear()),
	OWNERS: option('owners') ?? '@CriminalInjuriesCompensationAuthority/developers'
};

const noOverwrite = flag('no-overwrite');
const dryRun = flag('dry-run');
const sourceDir = path.join(__dirname, 'files');

const fill = (text) => text.replace(/\{\{(\w+)\}\}/g, (match, key) => values[key] ?? match);

const walk = (dir) =>
	fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const full = path.join(dir, entry.name);
		return entry.isDirectory() ? walk(full) : [full];
	});

for (const file of walk(sourceDir)) {
	const relative = path.relative(sourceDir, file);
	const dest = path.join(targetDir, relative);

	if (fs.existsSync(dest) && noOverwrite) {
		console.log(`skip     ${relative} (exists)`);
		continue;
	}

	console.log(`${fs.existsSync(dest) ? 'replace ' : 'create  '} ${relative}`);
	if (dryRun) {
		continue;
	}

	fs.mkdirSync(path.dirname(dest), { recursive: true });
	fs.writeFileSync(dest, fill(fs.readFileSync(file, 'utf8')));
	fs.chmodSync(dest, fs.statSync(file).mode);
}

const packageResult = mergePackage(targetDir, { dryRun, noOverwrite });
if (packageResult.status === 'missing') {
	console.log('skip     package.json (none in target, add one and re-run)');
} else if (packageResult.status === 'unchanged') {
	console.log('ok       package.json (already matches)');
} else {
	console.log(`${dryRun ? 'would update' : 'update  '} package.json`);
	for (const change of packageResult.changes) {
		console.log(`           ${change}`);
	}
	if (!dryRun) {
		console.log('Run "npm install" to update the lockfile.');
	}
}
