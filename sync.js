#!/usr/bin/env node
// Opens a PR on every repo listed in repos.txt with the current baseline files applied.
// Uses the GitHub CLI (gh), authenticated through GH_TOKEN. No dependencies.
//
// Usage: node sync.js [--repo <org/name>] [--dry-run]
//   --repo     only sync this repo (must be listed in repos.txt)
//   --dry-run  clone and apply the baseline, show what would change, push nothing

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const onlyIndex = args.indexOf('--repo');
const only = onlyIndex === -1 ? undefined : args[onlyIndex + 1];

const run = (command, commandArgs, options = {}) =>
	execFileSync(command, commandArgs, {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
		...options
	}).trim();

const getVersion = () => {
	if (process.env.BASELINE_VERSION) {
		return process.env.BASELINE_VERSION;
	}
	try {
		return run('git', ['describe', '--tags', '--always'], { cwd: __dirname });
	} catch {
		return 'dev';
	}
};

// repos.txt: one repo per line as "org/name", optionally followed by CODEOWNERS owners.
// Blank lines and lines starting with # are ignored.
const parseRepos = () =>
	fs
		.readFileSync(path.join(__dirname, 'repos.txt'), 'utf8')
		.split(/\r?\n/)
		.map((line) => line.replace(/#.*/, '').trim())
		.filter(Boolean)
		.map((line) => {
			const [slug, ...owners] = line.split(/\s+/);
			if (!/^[\w.-]+\/[\w.-]+$/.test(slug)) {
				throw new Error(`Invalid repo in repos.txt: "${slug}" (expected org/name)`);
			}
			return { slug, owners: owners.join(' ') };
		});

const version = getVersion();
const branch = `baseline/${version.replace(/[^\w.-]/g, '-')}`;

const syncRepo = ({ slug, owners }) => {
	const [org, repo] = slug.split('/');
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-'));

	try {
		run('gh', ['repo', 'clone', slug, dir, '--', '--depth', '1']);

		if (run('git', ['ls-remote', '--heads', 'origin', branch], { cwd: dir })) {
			return `skipped, branch ${branch} already exists`;
		}

		run('git', ['checkout', '-b', branch], { cwd: dir });

		const copyArgs = [path.join(__dirname, 'copy.js'), dir, '--org', org, '--repo', repo];
		if (owners) {
			copyArgs.push('--owners', owners);
		}
		run('node', copyArgs);

		// Keep the lockfile in step with the package.json changes. --ignore-scripts stops husky's
		// prepare script (and any other lifecycle script) from running in CI.
		const packageChanged = run('git', ['diff', '--name-only', '--', 'package.json'], { cwd: dir });
		if (packageChanged && fs.existsSync(path.join(dir, 'package-lock.json'))) {
			run('npm', ['install', '--package-lock-only', '--ignore-scripts'], { cwd: dir });
		}

		run('git', ['add', '-A'], { cwd: dir });
		const changes = run('git', ['status', '--porcelain'], { cwd: dir });
		if (!changes) {
			return 'already up to date';
		}

		if (dryRun) {
			return `would change:\n${changes.replace(/^/gm, '    ')}`;
		}

		run(
			'git',
			[
				'-c',
				'user.name=baseline-sync',
				'-c',
				'user.email=baseline-sync@users.noreply.github.com',
				'commit',
				'-m',
				`chore: apply baseline ${version}`
			],
			{ cwd: dir }
		);
		run('git', ['push', '-u', 'origin', branch], { cwd: dir });

		const releaseUrl = process.env.BASELINE_RELEASE_URL;
		const body = [
			`Applies baseline ${version}. Existing files were overwritten with the baseline versions.`,
			...(releaseUrl ? ['', `Release notes: ${releaseUrl}`] : []),
			'',
			'Review the diff before merging. Repo-specific content in these files is replaced, for example',
			'the section below the marker in `AGENTS.md`. Restore anything that should stay.'
		].join('\n');

		const url = run(
			'gh',
			[
				'pr',
				'create',
				'--repo',
				slug,
				'--head',
				branch,
				'--title',
				`Apply baseline ${version}`,
				'--body',
				body
			],
			{ cwd: dir }
		);
		return `opened ${url}`;
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
};

const repos = parseRepos().filter(({ slug }) => !only || slug === only);

if (repos.length === 0) {
	console.log(only ? `${only} is not listed in repos.txt` : 'repos.txt has no repos');
	process.exit(only ? 1 : 0);
}

console.log(`Baseline ${version}, branch ${branch}${dryRun ? ' (dry run)' : ''}`);

let failed = 0;
for (const entry of repos) {
	try {
		console.log(`${entry.slug}: ${syncRepo(entry)}`);
	} catch (error) {
		failed += 1;
		const detail = error.stderr ? String(error.stderr).trim() : error.message;
		console.error(`${entry.slug}: FAILED ${detail}`);
	}
}

process.exit(failed ? 1 : 0);
