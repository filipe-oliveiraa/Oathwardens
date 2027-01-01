// Keeps the documentation honest: links, paths, commands and code names must exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const DOCS = ['README.md', 'CONTRIBUTING.md', 'CLAUDE.md', 'CHANGELOG.md', 'docs/architecture.md', 'docs/balance.md', 'docs/releasing.md'];
const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
const code = ['src', 'tools'].flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => /\.(m?js|py|html)$/.test(f)).map((f) => readFileSync(join(d, f), 'utf8'))).join('\n');

for (const doc of DOCS) test(`${doc} matches the repository`, () => {
  const text = readFileSync(doc, 'utf8'), prose = text.replace(/```[\s\S]*?```/g, '');
  for (const [, link] of text.matchAll(/\]\((?!http)([^)#]+)/g)) assert.ok(existsSync(join(dirname(doc), link)), `broken link ${link}`);
  for (const [, name] of text.matchAll(/npm run ([\w:]+)/g)) assert.ok(scripts[name], `no such command: ${name}`);
  for (const [, path] of prose.matchAll(/`((?:src|tools|docs|test)\/[\w/.-]+)`/g)) assert.ok(existsSync(path), `no such path: ${path}`);
  for (const [, name] of prose.matchAll(/`([A-Za-z_]{3,})(?:\(\))?`/g)) assert.ok(code.includes(name) || scripts[name] || ['dist', 'main', 'CHROME', 'textContent'].includes(name), `not in the code: ${name}`);
  assert.ok(!text.includes('\u2014'), 'no em dashes');
});
