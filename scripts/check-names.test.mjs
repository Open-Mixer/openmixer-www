// SPDX-License-Identifier: GPL-3.0-or-later
// Proves the retired-names guard derives every old name from modules.json, keeps a name that is still a repository or
// still served, always refuses an old repository in repository form, sees the release words, and that the copy is the
// one deploy/naming-source.json records.
// Run: node --test scripts/

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findingsIn, isServed, matchers, retired, rewrite, scopeFiles, servedNames } from './check-names.mjs';

const MODULES = {
  renames: { packages: [
    { module: 'plugin-qualification', kind: 'deb', old: 'plugin-qualify', new: 'plugin-qualification' },
    { module: 'omx-dsp', kind: 'deb', old: 'omx-rta-read', new: 'omx-dsp-rta-read' },
  ] },
  modules: [
    { name: 'omx-clap', repo: 'omx-clap', migrate: { repo: { was: 'omx-clap-core', is: 'omx-clap' }, source: { was: 'omx-clap-host', is: 'omx-clap' } } },
    { name: 'plugin-qualification', repo: 'plugin-qualification', migrate: { repo: { was: 'plugin-qualify', is: 'plugin-qualification' } } },
    { name: 'diginet', repo: 'libdiginet', migrate: { pc: [{ was: 'libdiginet', is: 'diginet' }] } },
    { name: 'omx-plugins', repo: 'omx-plugins', migrate: { words: [{ was: 'omx_{{kernel}}_core.h', is: '{{kernel}}_core.h' }] } },
    { name: 'omx-dsp', repo: 'omx-dsp', migrate: { headers: [{ from: 'include/omxdsp/mix/omx_meter_view.h', to: 'include/omx-dsp/mix/meter_view.h' }] } },
  ],
};
const SERVED = servedNames('Package: plugin-qualify\nVersion: 0.25.0\n\nPackage: omx-rta-read\n\nPackage: libomx-clap1\n');
const m = matchers(MODULES, SERVED);
const texts = (s) => findingsIn(s, m).map((h) => h.text);

test('every kind of rename is derived; a template word and a moved source tree are not names', () => {
  const olds = retired(MODULES).map((e) => e.old).sort();
  assert.deepEqual(olds, ['libdiginet', 'omx-clap-core', 'omx-rta-read', 'omx_meter_view.h', 'plugin-qualify']);
});

test('a retired name that is not served is a finding, with its new name', () => {
  const [h] = findingsIn('apt install plugin-qualify\nthe omx-clap-core library', m);
  assert.equal(h.line, 2);
  assert.equal(h.now, 'omx-clap');
  assert.deepEqual(texts('apt install libomx-clap-core1 omx-clap-core-contract'), ['libomx-clap-core1', 'omx-clap-core-contract']);
  assert.deepEqual(texts('include omx_meter_view.h'), ['omx_meter_view.h']);
});

test('a name still served, or still a repository, is no finding as a word', () => {
  assert.deepEqual(texts('apt install plugin-qualify omx-rta-read; the libdiginet repository'), []);
  assert.ok(isServed('libomx-clap', servedNames('Package: libomx-clap1\n')));
  assert.ok(!isServed('libomx-clap', servedNames('Package: libomx-clap-core1\n')));
  assert.ok(servedNames('Package: plugin-qualification-db\nSource: plugin-db-qualification\n').has('plugin-db-qualification'), 'a source name is served');
  const still = matchers(MODULES, servedNames('Package: libomx-clap-core1\n'));
  assert.deepEqual(findingsIn('apt install libomx-clap-core1 omx-clap-core-contract', still).map((h) => h.text), ['omx-clap-core-contract']);
});

test('an old repository is a finding in repository form, served or not', () => {
  assert.deepEqual(texts('see https://github.com/Open-Mixer/plugin-qualify/issues/2 and plugin-qualify#229'),
    ['Open-Mixer/plugin-qualify', 'plugin-qualify#2']);
  assert.deepEqual(texts('Open-Mixer/plugin-qualification#3'), []);
});

test('the release words are findings; a word that only contains them is not', () => {
  assert.deepEqual(texts('in wave n13, after n36 publishes'), ['wave', 'n13', 'n36']);
  assert.deepEqual(texts('a waveform, n1, n100, #n13, v0.n13, section-n14, "passed,\\n17 xfailed"'), []);
});

test('rewrite writes the new names and leaves the served ones', () => {
  assert.equal(rewrite('omx-clap-core 0.39 and Open-Mixer/plugin-qualify#4, plugin-qualify 0.25', m),
    'omx-clap 0.39 and Open-Mixer/plugin-qualification#4, plugin-qualify 0.25');
  assert.equal(rewrite('libomx-clap-core1, omx-clap-core-contract', m), 'libomx-clap1, omx-clap-contract');
});

test('the copy is the file deploy/naming-source.json records', () => {
  const src = JSON.parse(readFileSync(new URL('../deploy/naming-source.json', import.meta.url), 'utf8'));
  const bytes = readFileSync(new URL('../deploy/naming-modules.json', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), src.names.sha256);
  assert.match(src.names.commit, /^[0-9a-f]{40}$/);
  assert.ok(retired(JSON.parse(bytes)).length > 100, 'the real naming table derives its renames');
});

test('the scope reads every text file a page is built from, YAML records included', () => {
  const d = mkdtempSync(join(tmpdir(), 'names-'));
  mkdirSync(join(d, 'content/features'), { recursive: true });
  for (const f of ['a.yml', 'b.yaml', 'c.md', 'd.png']) writeFileSync(join(d, 'content/features', f), 'x');
  assert.deepEqual(scopeFiles(d, ['content/features']).map((f) => f.slice(d.length + 1)).sort(),
    ['content/features/a.yml', 'content/features/b.yaml', 'content/features/c.md']);
});
