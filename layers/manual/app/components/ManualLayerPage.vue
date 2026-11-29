<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
/**
 * One page of the manual layer, rendered. The site uses this component as it is; a consumer
 * with its own manual chrome (the console's /help/) renders the layer's pages through its own
 * docs registry instead (manualLayer.routes: false) and never mounts this.
 *
 * Links: a relative link to another page of the docs tree becomes `<base>docs/<route>`, a plain
 * anchor, never a client-side route — the page it names may be published by another build (the
 * docs tree), and the router of this app does not own it. A link that leaves the docs tree (a
 * repository file) loses its href: the source repository is private.
 */
import MarkdownIt from 'markdown-it';
import { MANUAL_LAYER_DOC_PATHS, MANUAL_LAYER_VERSION, manualLayerText, type ManualLayerPage } from '#manual-layer';

const props = defineProps<{ page: ManualLayerPage; locale: string }>();
const baseURL = useRuntimeConfig().app.baseURL;

/** The console's heading slug, so a deep link written against /help/ anchors here too. */
function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[`*_]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

function hrefFor(href: string): string | undefined {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const at = href.indexOf('#');
  const hash = at >= 0 ? href.slice(at) : '';
  const path = at >= 0 ? href.slice(0, at) : href;
  if (path === '') return href;
  const parts = props.page.docPath.split('/').slice(0, -1);
  for (const seg of path.split('/')) {
    if (seg === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  const docPath = parts.join('/');
  if (!docPath.endsWith('.md')) return undefined;
  const slug = docPath.replace(/\.md$/, '').replace(/(^|\/)index$/, '');
  const localePrefix = props.locale !== 'en' && MANUAL_LAYER_DOC_PATHS.includes(docPath) ? `${props.locale}/` : '';
  return `${baseURL}${localePrefix}docs${slug === '' ? '' : `/${slug}`}${hash}`;
}

const html = computed(() => {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: false });
  const used = new Set<string>();
  md.renderer.rules.heading_open = (tokens, idx, options, _env, self) => {
    const base = slugify(tokens[idx + 1]?.content ?? '');
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    tokens[idx]!.attrSet('id', id);
    return self.renderToken(tokens, idx, options);
  };
  md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
    const tok = tokens[idx]!;
    const href = hrefFor(tok.attrGet('href') ?? '');
    if (href === undefined) tok.attrs = (tok.attrs ?? []).filter(([k]) => k !== 'href');
    else tok.attrSet('href', href);
    return self.renderToken(tokens, idx, options);
  };
  return md.render(props.page.source);
});
</script>

<template>
  <article class="manual-layer-page" :data-manual-layer="MANUAL_LAYER_VERSION" :lang="page.locale">
    <p v-if="page.fallback" class="manual-layer-fallback" data-manual-layer-fallback>{{ manualLayerText('notTranslated', locale) }}</p>
    <!-- eslint-disable-next-line vue/no-v-html — this layer's own build-time markdown, never visitor input -->
    <div v-html="html" />
    <p class="manual-layer-version">{{ manualLayerText('fromLayer', locale).replace('{version}', MANUAL_LAYER_VERSION) }}</p>
  </article>
</template>
