# baseline-repo

Base files (licence, security policy, lint/format config, hooks, etc.) to copy into a new or existing
CICA Node.js repo, by hand or as PRs opened by a tag (see below).

## Use

```bash
# preview
node copy.js /path/to/target-repo --dry-run

# copy (existing files are overwritten)
node copy.js /path/to/target-repo --org ministryofjustice --repo my-repo --owners "@ministryofjustice/my-team"

# keep existing files, only add missing ones
node copy.js /path/to/target-repo --no-overwrite
```

Existing files are overwritten, including repo-specific content such as the section below the marker in
`AGENTS.md`. Run it on a clean git working tree and review `git diff` before committing.

Placeholders filled in on copy: `{{REPO}}` (defaults to the target folder name), `{{ORG}}`, `{{YEAR}}`,
`{{OWNERS}}`.

## What's in `files/`

`LICENSE`, `SECURITY.md`, `AGENTS.md`, `biome.json`, `.editorconfig`, `.gitignore`, `.gitattributes`,
`.gitleaks.toml`, `.npmrc`, `.nvmrc`, `.c8rc.json`, `.husky/`, `scripts/hooks/`, `.github/CODEOWNERS`,
`.github/dependabot.yml`.

This first pass covers which files a repo should have. The contents of those files, `package.json`
dependencies and scripts, Node version updates and the hooks are still to do.

## After copying

- Review `AGENTS.md` and add repo-specific guidance below the shared marker.
- Check `CODEOWNERS` points at a team in the same org as the repo.

## Pushing the baseline to many repos

Tagging a release here opens a PR on every repo listed in `repos.txt`. The target repos need no setup.

1. Add repos to `repos.txt` (`org/name`, optionally followed by CODEOWNERS owners for repos outside the
   CICA org).
2. Add a repo secret `BASELINE_TOKEN`: a PAT or GitHub App token with `contents: write` and
   `pull requests: write` on every listed repo. The default `GITHUB_TOKEN` cannot write to other repos.
3. Publish a GitHub Release (Releases → Draft a new release, with a new tag such as `v1.0.0`). The
   **Sync baseline** workflow (`.github/workflows/sync.yml`) runs `sync.js`. Drafts and pre-releases do
   not trigger it. Each PR links to the release notes, so write them as a changelog of the baseline.

For each repo, `sync.js` clones it, runs `copy.js`, pushes a `baseline/<tag>` branch and opens a PR. It
skips repos that are already up to date or already have that branch, and carries on if one repo fails
(the run then exits non-zero).

To preview or run one repo by hand, use **Run workflow** on the Sync baseline workflow (dry run is on
by default), or locally with `gh` logged in:

```bash
node sync.js --dry-run
node sync.js --repo CriminalInjuriesCompensationAuthority/some-repo
```

Because files are overwritten, each PR replaces repo-specific content, such as the section below the
marker in `AGENTS.md`. Reviewers should check the diff before merging.

## Changing the baseline

Edit the files in `files/`. Re-run `copy.js` on a repo to pick up changes (review the diff first).
