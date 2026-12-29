#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pau Aliagas <linuxnow@gmail.com>
/**
 * The Zynthian page's install section names the versions the OpenMixer repository serves for the Raspberry Pi. They are
 * kept in app/data/zynthian-served.json with the day they were read; this holds them to the repository's index.
 *
 *   node scripts/zynthian-served.mjs --verify   red, by package, when the index serves another version or none
 *   node scripts/zynthian-served.mjs --sync     write what the index serves now, and today as the day it was read
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SERVED = 'app/data/zynthian-served.json';

/** Compares two dot-and-dash versions of ours: digits as numbers, the rest as text, left to right. */
export function newer(a, b) {
  const cut = (v) => v.match(/\d+|[^\d]+/g) ?? [];
  const [x, y] = [cut(a), cut(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined || y[i] === undefined) return y[i] === undefined;
    if (x[i] === y[i]) continue;
    const both = /^\d/.test(x[i]) && /^\d/.test(y[i]);
    return both ? Number(x[i]) > Number(y[i]) : x[i] > y[i];
  }
  return false;
}

/** The version apt would install of each package on a Raspberry Pi: the newest listed for arm64 or for every machine. */
export function versionsOf(index) {
  const out = new Map();
  for (const stanza of index.split(/\n\s*\n/)) {
    const name = /^Package: (.+)$/m.exec(stanza)?.[1].trim();
    const version = /^Version: (.+)$/m.exec(stanza)?.[1].trim();
    const arch = /^Architecture: (.+)$/m.exec(stanza)?.[1].trim();
    if (arch !== 'arm64' && arch !== 'all') continue;
    if (name && version && (!out.has(name) || newer(version, out.get(name)))) out.set(name, version);
  }
  return out;
}

/** The version as the page writes it: a package revision of 1 says nothing to a reader and is left out. */
export const shown = (version) => version.replace(/-1$/, '');

/** One finding for each package the page names at a version the index does not serve. */
export function findings(served, index) {
  const now = versionsOf(index);
  return Object.entries(served.packages).flatMap(([name, version]) => {
    if (!now.has(name)) return [`${name}: the page says ${version}, the repository serves none`];
    const v = shown(now.get(name));
    return v === version ? [] : [`${name}: the page says ${version}, the repository serves ${v}`];
  });
}

async function main(argv) {
  const mode = argv[0];
  if (mode !== '--verify' && mode !== '--sync') throw new Error('usage: zynthian-served.mjs --verify | --sync');
  const file = join(ROOT, SERVED);
  const served = JSON.parse(readFileSync(file, 'utf8'));
  const res = await fetch(served.index);
  if (!res.ok) throw new Error(`${served.index} answered ${res.status}`);
  const index = await res.text();
  if (mode === '--sync') {
    const now = versionsOf(index);
    for (const name of Object.keys(served.packages)) {
      if (!now.has(name)) throw new Error(`${name}: the repository serves none`);
      served.packages[name] = shown(now.get(name));
    }
    served.read = new Date().toISOString().slice(0, 10);
    writeFileSync(file, `${JSON.stringify(served, null, 2)}\n`);
    console.log(`zynthian-served: ${Object.keys(served.packages).length} packages written, read ${served.read}`);
    return;
  }
  const red = findings(served, index);
  for (const f of red) console.error(`zynthian-served: ${f}`);
  if (red.length) {
    console.error('zynthian-served: read the install section again, then npm run zynthian:served:sync');
    process.exit(1);
  }
  console.log(`zynthian-served: ${Object.keys(served.packages).length} packages, each as the repository serves it`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`zynthian-served: ${e.message}`);
    process.exit(1);
  });
}
