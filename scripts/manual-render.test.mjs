// SPDX-License-Identifier: GPL-3.0-or-later
//
// The manual layer's one renderer (layers/manual/app/utils/manual-render.ts): heading ids and the
// table of contents, a relative link read against the page's own path, an image, and the classes
// a consumer asks for. Both consumers call it, so this is the one place those rules are held.
//
// Run: node --test scripts/manual-render.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docSlug, renderManual, resolveDocPath, slugify } from '../layers/manual/app/utils/manual-render.ts';

test('a heading takes the console slug, a repeat takes a numbered one, and h2/h3 enter the contents', () => {
  const { html, toc } = renderManual('# Title\n\n## The `fader` *law*\n\n### Same\n\n## Same\n', { docPath: 'manual/x.md' });
  assert.match(html, /<h2 id="the-fader-law">/);
  assert.match(html, /<h3 id="same">/);
  assert.match(html, /<h2 id="same-2">/);
  assert.deepEqual(toc, [
    { id: 'the-fader-law', text: 'The `fader` *law*', level: 2 },
    { id: 'same', text: 'Same', level: 3 },
    { id: 'same-2', text: 'Same', level: 2 },
  ]);
  assert.equal(slugify('!!!'), 'section');
});

test('a relative link is read against the page: a docs page becomes a route, a repository file loses its href', () => {
  const src = '[a](../install/packages.md#pkgs) [b](index.md) [c](../../packages/x.ts) [d](https://x.org) [e](#here) [f](plain.png)';
  const { html } = renderManual(src, { docPath: 'manual/menus.md', baseURL: '/base/' });
  assert.match(html, /<a href="\/base\/docs\/install\/packages#pkgs">a<\/a>/);
  assert.match(html, /<a href="\/base\/docs\/manual">b<\/a>/);
  assert.match(html, /<a>c<\/a>/);
  assert.match(html, /<a href="https:\/\/x.org">d<\/a>/);
  assert.match(html, /<a href="#here">e<\/a>/);
  assert.match(html, /<a>f<\/a>/, 'a non-markdown target is not a docs page');
});

test('the consumer decides which pages are routes', () => {
  const routeFor = (p, hash) => (p === 'install/packages.md' ? `/r/${docSlug(p)}${hash}` : undefined);
  const { html } = renderManual('[a](../install/packages.md#x) [b](hrp.md)', { docPath: 'manual/menus.md', routeFor });
  assert.match(html, /<a href="\/r\/install\/packages#x">a<\/a>/);
  assert.match(html, /<a>b<\/a>/);
});

test('an image the consumer names is pointed at its URL; one it does not name stays as written', () => {
  const imageFor = (p) => (p.startsWith('manual/images/') ? `/served/${p}` : undefined);
  const { html } = renderManual('![shot](images/a.png) ![other](other/b.png) ![up](../../c.png) ![abs](/x.png)', { docPath: 'manual/menus.md', imageFor });
  assert.match(html, /src="\/served\/manual\/images\/a.png" alt="shot"/);
  assert.match(html, /src="other\/b.png"/);
  assert.match(html, /src="..\/..\/c.png"/);
  assert.match(html, /src="\/x.png"/);
});

test('classes land on the elements, a fence takes its well, and none are added when none are asked for', () => {
  const plain = renderManual('# T\n\ntext `c`\n\n```sh\nls\n```\n', { docPath: 'a.md' }).html;
  assert.doesNotMatch(plain.replace(/ class="language-sh"/, ''), /class=/);
  const styled = renderManual('# T\n\ntext `c`\n\n```sh\nls\n```\n', {
    docPath: 'a.md',
    classes: { h1: 'H', p: 'P', code: 'C' },
    fence: { pre: 'WELL', code: 'TYPE' },
  }).html;
  assert.match(styled, /<h1 class="H" id="t">/);
  assert.match(styled, /<p class="P">/);
  assert.match(styled, /<code class="C">c<\/code>/);
  assert.match(styled, /<pre class="WELL"><code class="TYPE language-sh">ls\n<\/code><\/pre>/);
});

test('a path that climbs out of the docs tree resolves to nothing', () => {
  assert.equal(resolveDocPath('a.md', '../x.md'), undefined);
  assert.equal(resolveDocPath('manual/a.md', '../install/b.md'), 'install/b.md');
  assert.equal(docSlug('install/index.md'), 'install');
  assert.equal(docSlug('index.md'), '');
});
