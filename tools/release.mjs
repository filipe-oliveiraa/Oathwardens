// Prepares a release: npm run release -- patch|minor|major [--skip-online]
// It checks everything, raises the version, dates the changelog and commits. Pushing publishes it.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SECTION = /^## Unreleased\n([\s\S]*?)(?=^## |(?![\s\S]))/m;
export const nextVersion = (v, kind) => { const [a, b, c] = v.split('.').map(Number); return { major: `${a + 1}.0.0`, minor: `${a}.${b + 1}.0`, patch: `${a}.${b}.${c + 1}` }[kind]; };
// The patch notes of one version, as used for the GitHub release.
export function notes(changelog, version) {
  const from = changelog.indexOf(`## ${version} `); if (from < 0) return '';
  const body = changelog.slice(changelog.indexOf('\n', from) + 1), end = body.search(/^## /m); return (end < 0 ? body : body.slice(0, end)).trim();
}
export function dateChangelog(changelog, version, date) {
  const m = changelog.match(SECTION); if (!m || !m[1].trim()) return null;
  return changelog.replace(SECTION, () => `## Unreleased\n\n## ${version} (${date})\n\n${m[1].trim()}\n\n`).trimEnd() + '\n';
}

function main() {
  const kind = process.argv[2], stop = (why) => { console.error('Stopped: ' + why); process.exit(1); };
  const sh = (c) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), run = (c) => execSync(c, { stdio: 'inherit' });
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')), version = nextVersion(pkg.version, kind);
  if (!version) stop('say which kind: patch, minor or major. See docs/releasing.md.');
  if (sh('git status --porcelain')) stop('commit or discard your changes first.');
  if (sh('git branch --show-current') !== 'main') stop('releases are made from main.');
  sh('git fetch origin main --tags'); if (sh('git rev-list --count HEAD..origin/main') !== '0') stop('main on GitHub has newer commits. Pull first.');
  const log = dateChangelog(readFileSync('CHANGELOG.md', 'utf8'), version, new Date().toLocaleDateString('sv-SE')); if (!log) stop('CHANGELOG.md has nothing under Unreleased.');
  // Two players must run the same rules. Catch a rules change that forgot to raise PROTOCOL.
  const last = `v${pkg.version}`, proto = (s) => (s.match(/PROTOCOL = (\d+)/) || [])[1];
  if (sh('git tag').split('\n').includes(last) && sh(`git diff --name-only ${last} -- src/sim`) && proto(sh(`git show ${last}:src/sim/data.js`)) === proto(readFileSync('src/sim/data.js', 'utf8'))) stop('src/sim changed since the last release. Raise PROTOCOL in src/sim/data.js.');
  run('npm test'); run('npm run build'); if (!process.argv.includes('--skip-online')) run('npm run test:online');
  writeFileSync('CHANGELOG.md', log); run(`npm version ${version} --no-git-tag-version`); run('npm run build');
  run('git add CHANGELOG.md package.json package-lock.json'); run(`git commit -m "Release ${version}"`);
  console.log(`\nVersion ${version} is ready. Publish it with: git push origin main`);
}
if (process.argv[2] === '--notes') console.log(notes(readFileSync('CHANGELOG.md', 'utf8'), process.argv[3]));
else if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
