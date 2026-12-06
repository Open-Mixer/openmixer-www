// SPDX-License-Identifier: GPL-3.0-or-later
//
// The manual layer (layers/manual) holds public pages and nothing else, in a structure both
// consumers can read: every page is English first, every locale carries the layer's same
// words, every image a page names is in the layer, and no page carries a citation of the
// private design tree. openmixer's docs/design/specs/2026-11-29-public-manual-layer.md §2-§3.
//
// Run: node --test scripts/manual-layer.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAYER_DIR, LAYER_LOCALES, REFERENCE_LOCALE, layerPages, routeOfDocPath } from '../layers/manual/routes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pages = layerPages();
const read = (locale, docPath) => readFileSync(join(LAYER_DIR, 'content', locale, docPath), 'utf8');

test('the layer holds at least one page, and every page has one route of its own', () => {
  assert.ok(pages.length > 0, 'the layer holds no page');
  assert.equal(new Set(pages.map((p) => p.route)).size, pages.length);
  assert.equal(routeOfDocPath('manual/index.md'), '/docs/manual');
  assert.equal(routeOfDocPath('manual/talkback.md'), '/docs/manual/talkback');
  assert.equal(resolve(LAYER_DIR), resolve(here, '../layers/manual'));
});

test('every locale carries the same words as English', () => {
  const keys = (locale) => Object.keys(JSON.parse(readFileSync(join(LAYER_DIR, 'i18n', `${locale}.json`), 'utf8'))).sort();
  for (const locale of LAYER_LOCALES) assert.deepEqual(keys(locale), keys(REFERENCE_LOCALE), `i18n/${locale}.json`);
});

test('a translation translates a page the layer holds', () => {
  for (const locale of LAYER_LOCALES.filter((l) => l !== REFERENCE_LOCALE)) {
    const dir = join(LAYER_DIR, 'content', locale);
    const translated = existsSync(dir) ? readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.md')) : [];
    for (const docPath of translated) assert.ok(pages.some((p) => p.docPath === docPath), `content/${locale}/${docPath} has no English page`);
  }
});

test('every image a page names is in the layer', () => {
  for (const { docPath } of pages) {
    const dir = dirname(docPath);
    for (const [, src] of read(REFERENCE_LOCALE, docPath).matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) {
      if (/^(https?:|data:)/.test(src)) continue;
      assert.ok(existsSync(join(LAYER_DIR, 'content', REFERENCE_LOCALE, dir, src)), `${docPath} names ${src}, which the layer lacks`);
    }
  }
});

test('no page cites the private design tree', () => {
  for (const { docPath } of pages) {
    const text = read(REFERENCE_LOCALE, docPath);
    assert.doesNotMatch(text, /^Governed by:/m, `${docPath} carries a Governed by: line`);
    assert.doesNotMatch(text, /docs\/design\//, `${docPath} names docs/design/`);
  }
});

test('a link of a page to another docs page names a page the site publishes, or the reader gets a dead link', () => {
  const listed = readFileSync(join(here, '../deploy/public-docs.txt'), 'utf8')
    .split('\n')
    .map((l) => l.trim().split(/\s+/)[0] ?? '')
    .filter((l) => l.endsWith('.md'));
  const published = new Set([...listed, ...pages.map((p) => p.docPath)]);
  for (const { docPath } of pages) {
    for (const [, href] of read(REFERENCE_LOCALE, docPath).matchAll(/(?<!!)\[[^\]]*\]\(([^)\s#]+\.md)(?:#[^)\s]*)?\)/g)) {
      if (/^https?:/.test(href)) continue;
      const parts = dirname(docPath) === '.' ? [] : dirname(docPath).split('/');
      for (const seg of href.split('/')) {
        if (seg === '..') parts.pop();
        else if (seg !== '.' && seg !== '') parts.push(seg);
      }
      const target = parts.join('/');
      // The renderer drops the href of a page that is not published (a test of that is manual-render.test.mjs);
      // the text then names a page nobody can open, so the page is edited rather than left to read so.
      assert.ok(published.has(target), `${docPath} links to ${target}, which the site does not publish`);
    }
  }
});
