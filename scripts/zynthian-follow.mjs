#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pau Aliagas <linuxnow@gmail.com>
//
// The Zynthian page follows the forks' own documents.
//
// app/pages/docs/zynthian.vue and its messages are written here, in English and Catalan, from what the Open-Mixer
// forks of Zynthian document about themselves. app/data/zynthian-shots.json records, under `follows`, each fork, the
// branch it is read from, the commit the page was last brought up to date with and the documents read at it; and,
// under a shot's `from`, the fork file a picture was copied from and the sha-256 of its bytes. Nothing else ties the
// page to the forks: before this, the forks' panels, RTA, V5 layout, looks and examples were documented and merged
// there and never reached the page.
//
//   node scripts/zynthian-follow.mjs            offline: every follow names a full commit and its documents; every
//                                               copied picture is the file it says it is, byte for byte
//   node scripts/zynthian-follow.mjs --verify   online: also each copied picture equals the fork's file at the
//                                               recorded commit, and each followed document and copied picture is the
//                                               same at the branch's tip. A document or a picture changed since is red,
//                                               by name: the page is behind the fork.
//   node scripts/zynthian-follow.mjs --sync     after the page is brought up to date: record each branch's tip, copy
//                                               every picture again from it and record its bytes
//
// The tip is read with `git ls-remote`, the files from raw.githubusercontent.com: no GitHub API call. The forks are
// public; the organisation is the workflow's own owner (GITHUB_REPOSITORY_OWNER), never a default.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFEST = 'app/data/zynthian-shots.json';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Offline findings for one manifest: a follow without a full commit or documents, a picture not its recorded bytes. */
export function checkManifest(manifest, readPublic) {
  const out = [];
  const follows = manifest.follows ?? [];
  if (follows.length === 0) out.push(`${MANIFEST}: no follows: the page names no fork it is written from`);
  const repos = new Set();
  for (const f of follows) {
    if (!/^[A-Za-z0-9._-]+$/.test(f.repo ?? '')) out.push(`follows: a repository name is missing or malformed: ${JSON.stringify(f.repo)}`);
    if (!f.branch) out.push(`follows ${f.repo}: no branch`);
    if (!/^[0-9a-f]{40}$/.test(f.commit ?? '')) out.push(`follows ${f.repo}: commit ${JSON.stringify(f.commit)} is not a full commit`);
    if (!Array.isArray(f.docs) || f.docs.length === 0) out.push(`follows ${f.repo}: no documents`);
    repos.add(f.repo);
  }
  for (const s of manifest.shots ?? []) {
    if (!s.from) continue;
    if (!repos.has(s.from.repo)) out.push(`${s.id}: from ${s.from.repo}, which the page does not follow`);
    if (!s.from.path) out.push(`${s.id}: from names no path`);
    const bytes = readPublic(s.file);
    if (bytes === null) out.push(`${s.id}: public${s.file} is missing`);
    else if (sha256(bytes) !== s.from.sha256) out.push(`${s.id}: public${s.file} is not ${s.from.repo}:${s.from.path} as copied (sha-256 ${sha256(bytes).slice(0, 12)}, recorded ${String(s.from.sha256).slice(0, 12)})`);
  }
  return out;
}

/**
 * Online findings: `tipOf(repo, branch)` gives the branch's tip, `fetchAt(repo, commit, path)` a file's bytes (null when
 * the file is not there). A picture not its bytes at the recorded commit, a document or a picture that changed or went
 * at the tip, is a finding by name.
 */
export async function drift(manifest, tipOf, fetchAt) {
  const out = [];
  const byRepo = new Map((manifest.follows ?? []).map((f) => [f.repo, f]));
  for (const f of byRepo.values()) {
    const tip = await tipOf(f.repo, f.branch);
    f.tip = tip;
    if (tip === f.commit) continue;
    for (const doc of f.docs) {
      const [then, now] = [await fetchAt(f.repo, f.commit, doc), await fetchAt(f.repo, tip, doc)];
      if (then === null) out.push(`${f.repo} ${doc}: not there at the recorded ${f.commit.slice(0, 10)}`);
      else if (now === null) out.push(`${f.repo} ${doc}: gone from ${f.branch} at ${tip.slice(0, 10)}`);
      else if (sha256(then) !== sha256(now)) out.push(`${f.repo} ${doc}: changed on ${f.branch} since ${f.commit.slice(0, 10)} (now ${tip.slice(0, 10)})`);
    }
  }
  for (const s of manifest.shots ?? []) {
    if (!s.from) continue;
    const f = byRepo.get(s.from.repo);
    if (!f) continue;
    const then = await fetchAt(f.repo, f.commit, s.from.path);
    if (then === null || sha256(then) !== s.from.sha256) out.push(`${s.id}: ${f.repo}:${s.from.path} at ${f.commit.slice(0, 10)} is not the picture copied`);
    if (f.tip && f.tip !== f.commit) {
      const now = await fetchAt(f.repo, f.tip, s.from.path);
      if (now === null) out.push(`${s.id}: ${f.repo}:${s.from.path} is gone from ${f.branch}`);
      else if (sha256(now) !== s.from.sha256) out.push(`${s.id}: ${f.repo}:${s.from.path} was taken again on ${f.branch}`);
    }
  }
  return out;
}

function org() {
  const o = process.env.GITHUB_REPOSITORY_OWNER;
  if (!o) throw new Error('zynthian-follow: GITHUB_REPOSITORY_OWNER is not set (the organization the forks live in)');
  return o;
}

function tipOf(repo, branch) {
  const line = execFileSync('git', ['ls-remote', `https://github.com/${org()}/${repo}`, `refs/heads/${branch}`], { encoding: 'utf8' }).trim();
  const sha = line.split(/\s+/)[0];
  if (!/^[0-9a-f]{40}$/.test(sha ?? '')) throw new Error(`zynthian-follow: ${repo} has no branch ${branch}`);
  return sha;
}

async function fetchAt(repo, commit, path) {
  const url = `https://raw.githubusercontent.com/${org()}/${repo}/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
  const r = await fetch(url);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`zynthian-follow: ${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

const readPublic = (file) => {
  const p = join(root, 'public', file);
  return existsSync(p) ? readFileSync(p) : null;
};

async function main(args) {
  const manifest = JSON.parse(readFileSync(join(root, MANIFEST), 'utf8'));
  if (args[0] === '--sync') {
    for (const f of manifest.follows) f.commit = tipOf(f.repo, f.branch);
    const byRepo = new Map(manifest.follows.map((f) => [f.repo, f]));
    for (const s of manifest.shots.filter((x) => x.from)) {
      const f = byRepo.get(s.from.repo);
      const bytes = await fetchAt(f.repo, f.commit, s.from.path);
      if (bytes === null) throw new Error(`zynthian-follow: ${s.id}: ${f.repo}:${s.from.path} is gone at ${f.commit}`);
      writeFileSync(join(root, 'public', s.file), bytes);
      s.from.sha256 = sha256(bytes);
    }
    writeFileSync(join(root, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
    for (const f of manifest.follows) console.log(`[zynthian-follow] ${f.repo} ${f.branch} recorded at ${f.commit}`);
    return 0;
  }
  const findings = checkManifest(manifest, readPublic);
  if (args[0] === '--verify' && findings.length === 0) findings.push(...(await drift(manifest, tipOf, fetchAt)));
  for (const f of findings) console.error(`[zynthian-follow] ${f}`);
  if (findings.length) {
    if (args[0] === '--verify') console.error('[zynthian-follow] the Zynthian page is behind its forks: bring app/pages/docs/zynthian.vue and docsZynthian (en, ca) up to date with them, then node scripts/zynthian-follow.mjs --sync');
    return 1;
  }
  console.log(`[zynthian-follow] the page follows ${manifest.follows.map((f) => `${f.repo}@${f.commit.slice(0, 10)}`).join(', ')}${args[0] === '--verify' ? ', each at its tip' : ''}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)));
}
