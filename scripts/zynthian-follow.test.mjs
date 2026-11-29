// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pau Aliagas <linuxnow@gmail.com>
// The Zynthian page drifted from its forks with nothing to say so: the forks' panels, RTA, V5 layout, looks and
// examples were documented there and never reached it. scripts/zynthian-follow.mjs holds it now; these are its rules,
// offline: the shipped manifest follows full commits and its copied pictures are their bytes, and drift() turns red on
// a followed document changed at the tip, a picture taken again there and a picture not the one copied.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkManifest, drift, MANIFEST, sha256 } from './zynthian-follow.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = () => JSON.parse(readFileSync(join(ROOT, MANIFEST), 'utf8'));
const readPublic = (file) => (existsSync(join(ROOT, 'public', file)) ? readFileSync(join(ROOT, 'public', file)) : null);

test('the shipped page follows zynthian-ui and zynthian-sys at full commits, every copied picture its bytes', () => {
  const m = manifest();
  assert.deepEqual(m.follows.map((f) => f.repo).sort(), ['zynthian-sys', 'zynthian-ui']);
  assert.ok(m.follows.find((f) => f.repo === 'zynthian-ui').docs.includes('docs/openmixer-panels-on-zynthian.md'));
  assert.ok(m.shots.filter((s) => s.from).length >= 13, 'the fork pictures are recorded with their source');
  assert.deepEqual(checkManifest(m, readPublic), []);
});

test('a copied picture changed here is red, by its id', () => {
  const m = manifest();
  const victim = m.shots.find((s) => s.from);
  const out = checkManifest(m, (file) => (file === victim.file ? Buffer.from('not the picture') : readPublic(file)));
  assert.equal(out.length, 1);
  assert.match(out[0], new RegExp(`^${victim.id}: public${victim.file} is not zynthian-ui:`));
});

test('a short commit, a follow with no documents and a picture from an unfollowed repository are red', () => {
  const m = manifest();
  m.follows[0].commit = m.follows[0].commit.slice(0, 10);
  m.follows[1].docs = [];
  m.shots.find((s) => s.from).from.repo = 'elsewhere';
  const out = checkManifest(m, readPublic).join('\n');
  assert.match(out, /is not a full commit/);
  assert.match(out, /no documents/);
  assert.match(out, /from elsewhere, which the page does not follow/);
});

/** A fake pair of forks: files[repo][commit][path] = text. */
function forks(files, tips) {
  return {
    tipOf: async (repo) => tips[repo],
    fetchAt: async (repo, commit, path) => {
      const t = files[repo]?.[commit]?.[path];
      return t === undefined ? null : Buffer.from(t);
    },
  };
}

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const small = (docText, picText, tipDoc = docText, tipPic = picText) => ({
  m: {
    follows: [{ repo: 'zynthian-ui', branch: 'openmixer', commit: A, docs: ['docs/panels.md'] }],
    shots: [{ id: 's1', file: '/x.png', from: { repo: 'zynthian-ui', path: 'docs/p.png', sha256: sha256(Buffer.from('pic')) } }],
  },
  files: { 'zynthian-ui': { [A]: { 'docs/panels.md': docText, 'docs/p.png': picText }, [B]: { 'docs/panels.md': tipDoc, 'docs/p.png': tipPic } } },
});

test('drift: the tip is the recorded commit, nothing to say', async () => {
  const { m, files } = small('doc', 'pic');
  const f = forks(files, { 'zynthian-ui': A });
  assert.deepEqual(await drift(m, f.tipOf, f.fetchAt), []);
});

test('drift: the tip moved and the followed document and pictures stayed the same, nothing to say', async () => {
  const { m, files } = small('doc', 'pic');
  const f = forks(files, { 'zynthian-ui': B });
  assert.deepEqual(await drift(m, f.tipOf, f.fetchAt), []);
});

test('drift: the followed document changed at the tip is red, by name', async () => {
  const { m, files } = small('doc', 'pic', 'doc with a new section');
  const f = forks(files, { 'zynthian-ui': B });
  assert.deepEqual(await drift(m, f.tipOf, f.fetchAt), [`zynthian-ui docs/panels.md: changed on openmixer since ${A.slice(0, 10)} (now ${B.slice(0, 10)})`]);
});

test('drift: a picture taken again at the tip, or gone, is red', async () => {
  const again = small('doc', 'pic', 'doc', 'pic taken again');
  let f = forks(again.files, { 'zynthian-ui': B });
  assert.deepEqual(await drift(again.m, f.tipOf, f.fetchAt), ['s1: zynthian-ui:docs/p.png was taken again on openmixer']);
  const gone = small('doc', 'pic');
  delete gone.files['zynthian-ui'][B]['docs/p.png'];
  f = forks(gone.files, { 'zynthian-ui': B });
  assert.deepEqual(await drift(gone.m, f.tipOf, f.fetchAt), ['s1: zynthian-ui:docs/p.png is gone from openmixer']);
});

test('drift: a picture that is not the fork file at the recorded commit is red', async () => {
  const { m, files } = small('doc', 'another picture');
  const f = forks(files, { 'zynthian-ui': A });
  assert.deepEqual(await drift(m, f.tipOf, f.fetchAt), [`s1: zynthian-ui:docs/p.png at ${A.slice(0, 10)} is not the picture copied`]);
});
