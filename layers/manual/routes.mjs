// SPDX-License-Identifier: GPL-3.0-or-later
// The routes the manual layer owns, read off its own content tree — never a hand list.
//
// A page is `content/en/<section>/<page>.md` and its route is `/docs/<section>/<page>`
// (`index.md` is the section itself). English is the layer's reference locale: a page exists
// when its English exists, and another locale's file is a translation of it. Read by the
// layer's module (one route per page, never a catch-all) and by the site's
// scripts/build-docs-tree.mjs (the docs tree's copy of a page the layer owns is not published).
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The layer's directory. */
export const LAYER_DIR = fileURLToPath(new URL('.', import.meta.url));
/** The reference locale: the one every page is written in first. */
export const REFERENCE_LOCALE = 'en';
/** The locales the layer carries a structure for. */
export const LAYER_LOCALES = ['en', 'ca'];

/** `manual/talkback.md` -> `/docs/manual/talkback`. */
export function routeOfDocPath(docPath) {
  const slug = docPath.replace(/\.md$/, '').replace(/(^|\/)index$/, '');
  return `/docs${slug === '' ? '' : `/${slug}`}`;
}

/** Every page the layer holds: its path within the docs tree and its route. */
export function layerPages(dir = LAYER_DIR) {
  const root = `${dir.replace(/\/$/, '')}/content/${REFERENCE_LOCALE}`;
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true })
    .map(String)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((docPath) => ({ docPath, route: routeOfDocPath(docPath) }));
}
