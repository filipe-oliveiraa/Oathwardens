import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextVersion, dateChangelog, notes } from '../tools/release.mjs';

test('version numbers go up correctly', () => { assert.equal(nextVersion('0.2.9', 'patch'), '0.2.10'); assert.equal(nextVersion('0.2.9', 'minor'), '0.3.0'); assert.equal(nextVersion('0.2.9', 'major'), '1.0.0'); assert.equal(nextVersion('0.2.9', 'x'), undefined); });
test('a release dates the unreleased notes and keeps the old ones', () => {
  const out = dateChangelog('# C\n\n## Unreleased\n\n- new $& thing\n\n## 0.1.0 (2027-01-01)\n\n- old\n', '0.2.0', '2027-01-02');
  assert.equal(out, '# C\n\n## Unreleased\n\n## 0.2.0 (2027-01-02)\n\n- new $& thing\n\n## 0.1.0 (2027-01-01)\n\n- old\n'); assert.equal(notes(out, '0.2.0'), '- new $& thing'); assert.equal(notes(out, '0.1.0'), '- old');
});
test('an empty release is refused', () => { assert.equal(dateChangelog('## Unreleased\n\n## 0.1.0 (x)\n\n- old\n', '0.2.0', 'd'), null); assert.equal(dateChangelog('## Unreleased\n', '0.2.0', 'd'), null); });
test('the released version has patch notes', () => { const v = JSON.parse(readFileSync('package.json', 'utf8')).version; assert.ok(notes(readFileSync('CHANGELOG.md', 'utf8'), v), v); });
