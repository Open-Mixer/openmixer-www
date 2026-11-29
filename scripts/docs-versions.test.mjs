// SPDX-License-Identifier: GPL-3.0-or-later
//
// The version bar of the docs trees (docs-versions.mjs): what a page of each version carries.
//
// Run: node --test scripts/docs-versions.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barFor, inject, relOf } from './docs-versions.mjs';

const versions = [
  { name: 'production', branch: 'main', revision: 'aaaaaaaaaa', pages: new Set(['manual/', 'manual/rta/']) },
  { name: 'staging', branch: 'release/0.2.5-hotfix', revision: 'bbbbbbbbbb', pages: new Set(['', 'manual/', 'manual/rta/']) },
  { name: 'devel', branch: 'devel', revision: 'cccccccccc', pages: new Set(['', 'manual/', 'manual/new/']) },
];
const PAGE = '<!DOCTYPE html><html lang="en"><head><title>x</title></head><body><div id="__nuxt"><header>docs</header></div></body></html>';

test('a page is placed by its version: production under /docs/, the others under their mount', () => {
  assert.equal(relOf('docs/manual/rta/index.html', 'production'), 'manual/rta/');
  assert.equal(relOf('docs/staging/docs/manual/rta/index.html', 'staging'), 'manual/rta/');
  assert.equal(relOf('docs/staging/docs/index.html', 'staging'), '');
  assert.equal(relOf('docs/rest/index.html', 'production'), null, "this site's own /docs pages are not the tree's");
  assert.equal(relOf('docs/staging/manual/user/index.html', 'staging'), null);
});

test('the switcher opens the same page in each version, or its hub when it has none', () => {
  const bar = barFor({ versions, current: 'devel', rel: 'manual/rta/', lang: 'en' });
  assert.match(bar, /href="\/docs\/manual\/rta\/" data-omx-version="production"/);
  assert.match(bar, /href="\/docs\/staging\/docs\/manual\/rta\/" data-omx-version="staging"/);
  assert.match(bar, /href="\/docs\/devel\/docs\/" data-omx-version="devel" title="openmixer devel at cccccccccc" aria-current="page">Development</);
});

test('staging and devel carry the banner linking the production page; production does not', () => {
  const staging = barFor({ versions, current: 'staging', rel: 'manual/rta/', lang: 'en' });
  assert.match(staging, /Development docs\. This may change\. <a href="\/docs\/manual\/rta\/" data-omx-version="production">Read the production page</);
  assert.doesNotMatch(barFor({ versions, current: 'production', rel: 'manual/rta/', lang: 'en' }), /This may change/);
});

test('a Catalan page reads the Catalan words', () => {
  assert.match(barFor({ versions, current: 'staging', rel: '', lang: 'ca' }), /Documentació de desenvolupament\. Pot canviar\./);
});

test('the bar goes before the app root, noindex into the head, and never twice', () => {
  const bar = barFor({ versions, current: 'staging', rel: 'manual/', lang: 'en' });
  const out = inject(PAGE, { bar, noindex: true });
  assert.ok(out.indexOf('id="omx-docs-version"') < out.indexOf('<div id="__nuxt"'), 'outside the hydrated root');
  assert.ok(out.indexOf('<meta name="robots" content="noindex">') < out.indexOf('</head>'));
  assert.doesNotMatch(inject(PAGE, { bar, noindex: false }), /noindex/);
  assert.equal(inject(out, { bar, noindex: true }), null, 'a page that has the bar is refused');
  const forward = '<html><head><meta http-equiv="refresh" content="0; url=/docs"></head></html>';
  assert.equal(inject(forward, { bar, noindex: false }), undefined, 'a production forward is left as it is');
  assert.equal(inject(forward, { bar, noindex: true }), '<html><head><meta http-equiv="refresh" content="0; url=/docs"><meta name="robots" content="noindex"></head></html>', 'a staging forward gets noindex, no bar');
});
