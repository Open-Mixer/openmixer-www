#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pau Aliagas <linuxnow@gmail.com>
//
// Each docs tree follows its openmixer branch, the way the Zynthian page follows its forks (zynthian-follow.mjs).
//
// deploy/docs-tree.<channel>.txt names, beside the release and the sha256, the openmixer revision the tree was built
// from and the branch it follows (scripts/docs-channels.mjs): main for production, the console's release line for
// staging, devel for devel.
//
//   node scripts/docs-follow.mjs            offline: every pin names a release, an asset, a sha-256, a revision and a
//                                           branch, and the release is the tag a tree of that channel and revision has
//   node scripts/docs-follow.mjs --verify   also, against an openmixer checkout (OPENMIXER_SRC, default ../openmixer):
//                                           red, by channel, when the branch has moved past the pinned revision and
//                                           what a tree is built from (docs/, packages/website/) changed since. The
//                                           tree is then older than its branch: build and pin it again
//                                           (the docs-trees playbook of the operations repository does both).
//   node scripts/docs-follow.mjs --json     the --verify findings, one object per channel, for the playbook
//
// openmixer is private, so --verify runs where its checkout is (the desk, the playbook); the site's own CI runs the
// offline half. The branch is read as origin/<branch> of the checkout after a fetch the caller makes.

import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHANNEL_NAMES, WWW_ROOT, checkPin, pinPath, readPin } from './docs-channels.mjs';

/** What a docs tree is built from, in the openmixer checkout. */
export const TREE_SOURCES = ['docs/', 'packages/website/'];

/** For one channel: { channel, branch, pinned, tip, behind, changed } from `git(args)` in the checkout. */
export function followOf(name, pin, git) {
  const tip = git(['rev-parse', '--short=10', `origin/${pin.branch}`]).trim();
  // a channel whose pin names no tree yet: the first one is owed
  if (!pin.openmixer) return { channel: name, branch: pin.branch, pinned: null, tip, behind: -1, changed: 1, onBranch: true, needsTree: true };
  const pinned = git(['rev-parse', '--short=10', `${pin.openmixer}^{commit}`]).trim();
  const behind = Number(git(['rev-list', '--count', `${pinned}..${tip}`]).trim());
  const changed = behind === 0 ? [] : git(['diff', '--name-only', pinned, tip, '--', ...TREE_SOURCES]).split('\n').filter(Boolean);
  // a tree built from a commit its branch does not contain (a working branch ahead of it) is not that branch's docs
  const onBranch = Number(git(['rev-list', '--count', `${tip}..${pinned}`]).trim()) === 0;
  // what the playbook builds: a tree older than its branch, or one its branch does not contain
  return { channel: name, branch: pin.branch, pinned, tip, behind, changed: changed.length, onBranch, needsTree: changed.length > 0 || !onBranch };
}

export function findingsOf(f) {
  if (f.pinned === null) return [`${f.channel}: no tree is pinned yet; ${f.branch} is at ${f.tip}`];
  if (!f.onBranch) return [`${f.channel}: the tree is openmixer ${f.pinned}, a commit ${f.branch} (at ${f.tip}) does not contain`];
  return f.changed > 0
    ? [`${f.channel}: the tree is openmixer ${f.pinned}; ${f.branch} is at ${f.tip}, ${f.behind} commit(s) on, ${f.changed} docs file(s) changed`]
    : [];
}

function main(args) {
  const findings = [];
  const pins = Object.fromEntries(CHANNEL_NAMES.map((c) => [c, readPin(c)]));
  const json = args.includes('--json');
  for (const c of CHANNEL_NAMES) findings.push(...(json ? (pins[c].branch ? [] : [`${pinPath(c)}: no branch line`]) : checkPin(c, pins[c])));
  const online = args.includes('--verify') || json;
  const follows = [];
  if (online && findings.length === 0) {
    const src = resolve(WWW_ROOT, process.env.OPENMIXER_SRC || '../openmixer');
    const git = (a) => execFileSync('git', ['-C', src, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    for (const c of CHANNEL_NAMES) {
      const f = followOf(c, pins[c], git);
      follows.push(f);
      findings.push(...findingsOf(f));
    }
  }
  if (json && follows.length === CHANNEL_NAMES.length) {
    console.log(JSON.stringify(follows, null, 2));
    return 0;
  }
  for (const f of findings) console.error(`[docs-follow] ${f}`);
  if (findings.length) {
    if (online) console.error('[docs-follow] a docs tree is behind its branch: the docs-trees playbook builds and pins it again');
    return 1;
  }
  console.log(
    `[docs-follow] ${CHANNEL_NAMES.map((c) => `${c} ${pins[c].branch}@${pins[c].openmixer}`).join(', ')}${online ? ', each with its branch' : ''}`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
