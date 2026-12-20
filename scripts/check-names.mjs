#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pau Aliagas <linuxnow@gmail.com>
//
// No page of the Zynthian book, or of the pages its cover links, names a package, repository, tool or header by a name
// the naming standard has retired, or carries an internal release word.
//
// The renames have ONE source, omx-contract's naming/modules.json. deploy/naming-modules.json is its byte copy, and
// deploy/naming-source.json names the repository, the commit and the sha-256 it was copied at: nothing here types an old
// name by hand. From it every retired name is derived (the package renames, and each module's repository, library,
// pkg-config, directory, tool, word, file and header renames; a module's source tree is not a name a reader meets).
// Two kinds of old name are still right to print, and both are read, never listed:
//   - a module's repository name as modules.json has it today (libdiginet stays a repository while its pkg-config
//     module is diginet);
//   - a package (or a source package) the served Debian repository (deploy/naming-source.json `served`) still
//     publishes under that name, or a library whose package carries it with its soname digit or -dev: a page tells a
//     reader to install what is served. When the renamed package is published there the old name stops being served, and the page goes red.
// A repository's old name is always red as a repository (Open-Mixer/<old>, <old>#<n>), served package or not.
// The internal release words are a cluster name (n12 .. n39) and "wave".
//
//   node scripts/check-names.mjs                 the pages of deploy/naming-source.json `scope`; exit 1 on a finding,
//                                                2 when the served index or the copy cannot be read (never a pass)
//   node scripts/check-names.mjs --verify        also: the copy equals naming/modules.json at the recorded commit
//   node scripts/check-names.mjs --served FILE   read the served index from FILE instead of the network
//   node scripts/check-names.mjs --rewrite F...  write each retired name in the files F as its new name (a page's
//                                                source, never a generated page); the release words are left to a person
//   node scripts/check-names.mjs --list          every retired name, its new name and whether it is served

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SOURCE = 'deploy/naming-source.json';
export const COPY = 'deploy/naming-modules.json';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const HEADER_ROOTS = /^(?:include|src|lv2|renderer|store)\//;

/** A header rename as a reader meets it: the base name, or the path below include/ when the old one had a directory. */
function headerName(p) {
  if (!p) return '';
  return p.includes('/') && !HEADER_ROOTS.test(p) ? p : basename(p);
}

/**
 * Every retired name of one modules.json: [{ old, new, kind, repo }]. `repo` marks a repository rename, whose old name
 * is red in repository form whatever else is served. A template word ({{kernel}}) is a pattern, not a name.
 */
export function retired(modules) {
  const out = new Map();
  const add = (old, now, kind, repo = false) => {
    if (!old || old === now || old.includes('{{')) return;
    const had = out.get(old);
    out.set(old, { old, new: now ?? had?.new ?? '', kind: had?.kind ?? kind, repo: repo || (had?.repo ?? false) });
  };
  for (const p of modules?.renames?.packages ?? []) add(p.old, p.new, `${p.kind} package`);
  for (const m of modules?.modules ?? []) {
    for (const [k, v] of Object.entries(m.migrate ?? {})) {
      if (k === 'source') continue;   // a source tree moved inside its repository: not a name a page shows
      for (const e of list(v)) {
        if (k === 'headers') {
          const now = headerName(e.to ?? e.is);
          for (const w of [...list(e.from), ...list(e.was)])
            if (basename(w) !== basename(e.to ?? e.is ?? '')) add(headerName(w), now, 'header');
        } else if (k === 'files') {
          if (basename(e.from) !== basename(e.to)) add(basename(e.from), basename(e.to), 'file');
        } else if (e && typeof e === 'object' && 'was' in e) {
          add(e.was, e.is, k === 'repo' ? 'repository' : k.replace(/s$/, ''), k === 'repo');
        }
      }
    }
  }
  return [...out.values()];
}

/** The repository names modules.json has today. */
export const repos = (modules) => new Set((modules?.modules ?? []).map((m) => m.repo).filter(Boolean));

/** The names a Debian Packages index serves: every package, and every source it names them from. */
export function servedNames(index) {
  return new Set([...String(index).matchAll(/^(?:Package|Source):\s*(\S+)/gm)].map((m) => m[1]));
}

/** Whether an old name is still served: a package of that name, or of it with a soname digit or -dev. */
export function isServed(old, served) {
  const stem = new RegExp(`^${esc(old)}(?:\\d+|-dev)?$`);
  for (const p of served) if (stem.test(p)) return true;
  return false;
}

const tokenRe = (old) => (old.endsWith('.h') ? esc(old) : `(?<![\\w.-])${esc(old)}(?![\\w-])`);
const repoFormRe = (old) => `(?:Open-Mixer(?:-dev)?/${esc(old)}(?![\\w-])|(?<![\\w./-])${esc(old)}#\\d)`;
// once a repository's rename is published (its old name no longer served), every package spelled from the old name is
// retired with it: libomx-clap-core1, omx-clap-core-contract
const stemRe = (old) => `(?<![\\w.-])(?:lib)?${esc(old)}(?:\\d+|-[a-z0-9][\\w-]*)?(?![\\w-])`;

/** The internal release words: a cluster name and "wave". */
export const RELEASE_WORDS = /(?<![\w/.#\\-])n(?:1[2-9]|2\d|3\d)(?![\w.-])|\bwaves?\b/gi;

/**
 * The matchers of one derivation: { names: [{ entry, re }], repoForms: [{ entry, re }] }. A name a module repository
 * still carries, or one still served, is no finding as a bare word.
 */
export function matchers(modules, served) {
  const current = repos(modules);
  const names = [];
  const repoForms = [];
  for (const e of retired(modules)) {
    if (e.repo) repoForms.push({ entry: e, re: new RegExp(repoFormRe(e.old), 'g') });
    if (current.has(e.old) || isServed(e.old, served)) continue;
    names.push({ entry: e, re: new RegExp(e.repo ? stemRe(e.old) : tokenRe(e.old), 'g') });
  }
  return { names, repoForms, served };
}

/** The findings in one text: [{ line, text, now, kind }]. */
export function findingsIn(text, m) {
  const out = [];
  const lines = String(text).split('\n');
  lines.forEach((l, i) => {
    for (const { entry, re } of [...m.repoForms, ...m.names]) {
      for (const hit of l.matchAll(re)) {
        if (m.served?.has(hit[0])) continue;   // a package of that stem that is served under its name
        out.push({ line: i + 1, text: hit[0], now: hit[0].replace(entry.old, entry.new), kind: entry.kind });
      }
    }
    for (const hit of l.matchAll(RELEASE_WORDS)) out.push({ line: i + 1, text: hit[0], now: '', kind: 'release word' });
  });
  return out;
}

/** A retired name written as its new one, in one text: repository forms first, then the bare names. */
export function rewrite(text, m) {
  let s = String(text);
  for (const { entry, re } of m.repoForms) s = s.replace(re, (hit) => hit.replace(entry.old, entry.new));
  for (const { entry, re } of m.names) s = s.replace(re, (hit) => (m.served?.has(hit) ? hit : hit.replace(entry.old, entry.new)));
  return s;
}

const TEXT = /\.(?:html|md|json|vue|ts|mjs|txt|ya?ml)$/;

/** The files of the scope: each entry a file, or a directory read whole. */
export function scopeFiles(base, scope) {
  const out = [];
  const walk = (p) => {
    if (!existsSync(p)) return;
    if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) walk(join(p, f));
    else if (TEXT.test(p)) out.push(p);
  };
  for (const s of scope) walk(join(base, s));
  return out;
}

const sha256 = (b) => createHash('sha256').update(b).digest('hex');

async function fetchText(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}

function die(msg, code = 2) {
  console.error(`check-names: ${msg}`);
  process.exit(code);
}

async function main(argv) {
  const src = JSON.parse(readFileSync(join(root, SOURCE), 'utf8'));
  const bytes = readFileSync(join(root, COPY));
  if (sha256(bytes) !== src.names.sha256)
    die(`${COPY} is not the copy ${SOURCE} records (sha-256 ${sha256(bytes).slice(0, 12)}, recorded ${src.names.sha256.slice(0, 12)})`);
  const modules = JSON.parse(bytes.toString('utf8'));
  const at = (flag) => argv.indexOf(flag);
  if (at('--verify') >= 0) {
    const url = `https://raw.githubusercontent.com/${src.names.repo}/${src.names.commit}/${src.names.path}`;
    const there = await fetchText(url).catch((e) => die(`cannot read ${url}: ${e.message}`));
    if (sha256(there) !== src.names.sha256) die(`${COPY} differs from ${src.names.repo}:${src.names.path} at ${src.names.commit.slice(0, 10)}`, 1);
  }
  let index;
  if (at('--served') >= 0) index = readFileSync(argv[at('--served') + 1], 'utf8');
  else index = await fetchText(src.served).catch((e) => die(`cannot read the served index ${src.served}: ${e.message}`));
  const served = servedNames(index);
  if (served.size === 0) die(`the served index ${src.served} names no package`);
  const m = matchers(modules, served);
  if (at('--list') >= 0) {
    for (const e of retired(modules))
      console.log(`${e.old}\t${e.new}\t${e.kind}\t${repos(modules).has(e.old) ? 'current repository' : isServed(e.old, served) ? 'served' : 'retired'}${e.repo ? '\trepository rename' : ''}`);
    return 0;
  }
  if (at('--rewrite') >= 0) {
    for (const f of argv.slice(at('--rewrite') + 1)) {
      const t = readFileSync(f, 'utf8');
      const n = rewrite(t, m);
      if (n !== t) { writeFileSync(f, n); console.log(`rewrote ${f}`); }
    }
    return 0;
  }
  let bad = 0;
  for (const f of scopeFiles(root, src.scope)) {
    for (const h of findingsIn(readFileSync(f, 'utf8'), m)) {
      bad++;
      console.log(`${relative(root, f)}:${h.line}: "${h.text}" (${h.kind}${h.now ? `, now ${h.now}` : ''})`);
    }
  }
  console.log(bad ? `${bad} retired name(s) or release word(s); renames from ${src.names.repo} ${src.names.commit.slice(0, 10)}` : 'no retired name, no release word');
  return bad ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c));
}
