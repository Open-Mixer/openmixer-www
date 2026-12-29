// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pau Aliagas <linuxnow@gmail.com>
// The Zynthian page told people to install packages the repository did not serve. scripts/zynthian-served.mjs holds
// the versions it names to the index; these are its rules, offline.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findings, versionsOf } from './zynthian-served.mjs';

const INDEX = `Package: plugin-hostd
Architecture: arm64
Version: 0.9.4-1

Package: plugin-hostd
Architecture: arm64
Version: 0.27.1-1

Package: plugin-hostd
Architecture: amd64
Version: 0.30.0-1

Package: omx-rta-read
Architecture: arm64
Version: 0.35.1-2
`;

test('a package listed at several versions is served at the newest for the Pi, numbers compared as numbers and amd64 left out', () => {
  assert.equal(versionsOf(INDEX).get('plugin-hostd'), '0.27.1-1');
});

test('the page is green on what is served, and red by name on another version and on a package not served', () => {
  assert.deepEqual(findings({ packages: { 'plugin-hostd': '0.27.1', 'omx-rta-read': '0.35.1-2' } }, INDEX), []);
  assert.deepEqual(findings({ packages: { 'plugin-hostd': '0.30.0', 'plugin-qualify': '0.22.0' } }, INDEX), [
    'plugin-hostd: the page says 0.30.0, the repository serves 0.27.1',
    'plugin-qualify: the page says 0.22.0, the repository serves none',
  ]);
});
