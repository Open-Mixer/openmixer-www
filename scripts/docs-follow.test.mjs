// SPDX-License-Identifier: GPL-3.0-or-later
//
// A docs tree follows its openmixer branch (docs-follow.mjs), on a fake checkout.
//
// Run: node --test scripts/docs-follow.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findingsOf, followOf } from './docs-follow.mjs';
import { checkPin } from './docs-channels.mjs';

/** A checkout where `tip` is `behind` commits past the pin, with `changed` docs files between, `ahead` past the tip. */
const checkout = ({ behind = 0, changed = 0, ahead = 0 }) => (args) => {
  if (args[0] === 'rev-parse') return args[2].startsWith('origin/') ? 'a0a0a0a0a0\n' : 'b0b0b0b0b0\n';
  if (args[0] === 'rev-list') return `${args[2].startsWith('b0') ? behind : ahead}\n`;
  if (args[0] === 'diff') return Array.from({ length: changed }, (_, i) => `docs/manual/p${i}.md`).join('\n');
  throw new Error(`unexpected git ${args.join(' ')}`);
};
const pin = { release: 'docs-devel-b0b0b0b0b0', asset: 'docs-tree.tar.gz', sha256: 'a'.repeat(64), openmixer: 'b0b0b0b0b0', branch: 'devel' };

test('a tree at its branch, or behind it by commits that leave the docs alone, follows', () => {
  assert.deepEqual(findingsOf(followOf('devel', pin, checkout({}))), []);
  assert.deepEqual(findingsOf(followOf('devel', pin, checkout({ behind: 4, changed: 0 }))), []);
});

test('a branch whose docs changed since the tree is red, by channel', () => {
  const f = followOf('devel', pin, checkout({ behind: 4, changed: 2 }));
  assert.equal(f.changed, 2);
  assert.match(findingsOf(f)[0], /^devel: the tree is openmixer b0b0b0b0b0; devel is at a0a0a0a0a0, 4 commit\(s\) on, 2 docs file\(s\) changed/);
});

test('a tree from a commit the branch does not contain is red', () => {
  assert.match(findingsOf(followOf('production', { ...pin, branch: 'main' }, checkout({ ahead: 1 })))[0], /a commit main \(at a0a0a0a0a0\) does not contain/);
  assert.equal(followOf('production', { ...pin, branch: 'main' }, checkout({ ahead: 1 })).needsTree, true, 'the playbook builds it');
  assert.equal(followOf('devel', pin, checkout({ behind: 4, changed: 0 })).needsTree, false);
});

test('a channel with no tree yet owes its first one', () => {
  const f = followOf('staging', { branch: 'release/0.2.5-hotfix' }, checkout({}));
  assert.equal(f.changed, 1);
  assert.match(findingsOf(f)[0], /no tree is pinned yet/);
});

test('a pin is whole, and its release is the tag of its channel', () => {
  assert.deepEqual(checkPin('devel', pin), []);
  assert.match(checkPin('devel', { ...pin, release: 'docs-b0b0b0b0b0' }).join(), /the tag of a devel tree from b0b0b0b0b0 is docs-devel-b0b0b0b0b0/);
  assert.match(checkPin('staging', { branch: 'x' }).join(), /no release line/);
});
