// SPDX-License-Identifier: GPL-3.0-or-later
//
// The three versions of the documentation tree, in one place.
//
//   production  /docs/          the docs of openmixer main, what a released console runs
//   staging     /docs/staging/  the docs of the console's release line (the pin's `branch` line names it)
//   devel       /docs/devel/    the docs of openmixer devel
//
// Each version is the same openmixer `packages/website` build (scripts/build-docs-tree.mjs), from its own pinned
// tree: deploy/docs-tree.<channel>.txt names a release of this repository, its tarball, the tarball's sha256, the
// openmixer revision it was built from and the openmixer branch it follows. The production tree is built for the
// site's own base and publishes its /docs/** routes at /docs/**, as it always has. A staging or devel tree is built
// for the base `<site base>docs/<channel>/`, so the whole build lives under its mount and its routes read
// /docs/<channel>/docs/<section>/...; the mount's own index forwards to that tree's docs hub. A tree built for one
// mount is refused at another (build-docs-tree.mjs compares the base it was built for).
//
// Read by build-docs-tree.mjs (where a tree goes), fetch-docs-tree.sh and pin-docs-tree.sh (which pin file),
// docs-versions.mjs (the switcher, the banner, noindex), docs-follow.mjs (a tree older than its branch is red) and
// nuxt.config.ts (the mounts are not this app's routes).

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WWW_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** In the order the switcher shows them. `released` is the one version a search engine indexes. */
export const CHANNELS = [
  { name: 'production', released: true },
  { name: 'staging', released: false },
  { name: 'devel', released: false },
];

export const CHANNEL_NAMES = CHANNELS.map((c) => c.name);

export function channel(name) {
  const c = CHANNELS.find((x) => x.name === name);
  if (!c) throw new Error(`docs-channels: no channel "${name}" (one of ${CHANNEL_NAMES.join(', ')})`);
  return c;
}

/** The pin file of a channel, relative to the repository. */
export const pinPath = (name) => `deploy/docs-tree.${channel(name).name}.txt`;

/** Where a channel's build lives under the site, relative to the site root: '' for production, 'docs/<name>/' else. */
export const prefixOf = (name) => (channel(name).released ? '' : `docs/${name}/`);

/** The base URL a channel's tree is built for, given the site's own base ('/' at a domain root). */
export const treeBaseOf = (name, siteBase = '/') => `${siteBase.replace(/\/*$/, '/')}${prefixOf(name)}`;

/** The site path of a channel's docs page for a path relative to the docs root ('' = the hub, 'manual/' ...). */
export const docsUrlOf = (name, rel = '', siteBase = '/') => `${treeBaseOf(name, siteBase)}docs/${rel}`;

/** The pin's fields: release, asset, sha256, openmixer, branch. */
export function readPin(name, root = WWW_ROOT) {
  const file = join(root, pinPath(name));
  if (!existsSync(file)) return {};
  const text = readFileSync(file, 'utf8');
  const out = {};
  for (const line of text.split('\n')) {
    const m = /^(release|asset|sha256|openmixer|branch)\s+(\S+)\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

/** Offline findings for one pin: a field missing or malformed. */
export function checkPin(name, pin) {
  const out = [];
  const where = pinPath(name);
  for (const k of ['release', 'asset', 'sha256', 'openmixer', 'branch']) if (!pin[k]) out.push(`${where}: no ${k} line`);
  if (pin.sha256 && !/^[0-9a-f]{64}$/.test(pin.sha256)) out.push(`${where}: sha256 ${pin.sha256} is not a sha-256`);
  if (pin.openmixer && !/^[0-9a-f]{7,40}$/.test(pin.openmixer)) out.push(`${where}: openmixer ${pin.openmixer} is not a commit`);
  const wantTag = channel(name).released ? `docs-${pin.openmixer}` : `docs-${name}-${pin.openmixer}`;
  if (pin.release && pin.openmixer && pin.release !== wantTag) out.push(`${where}: release ${pin.release}, the tag of a ${name} tree from ${pin.openmixer} is ${wantTag}`);
  return out;
}
