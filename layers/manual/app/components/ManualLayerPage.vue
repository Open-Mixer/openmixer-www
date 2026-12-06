<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
/**
 * One page of the manual layer, rendered. The site uses this component as it is; a consumer
 * with its own manual chrome (the console's /help/) renders the layer's pages through its own
 * docs registry instead (manualLayer.routes: false) and never mounts this.
 *
 * Rendering is the layer's one renderer (`utils/manual-render.ts`), the same the console calls. A relative
 * link to another page of the docs tree becomes `<base>docs/<route>`, a plain anchor, never a client-side
 * route — the page it names may be published by another build (the docs tree), and the router of this
 * app does not own it. A link that leaves the docs tree (a repository file) loses its href: the source
 * repository is private.
 */
import { MANUAL_LAYER_DOC_PATHS, MANUAL_LAYER_VERSION, manualLayerText, type ManualLayerPage } from '#manual-layer';
import { docSlug, renderManual } from '#manual-render';
import { MANUAL_PUBLISHED } from '#manual-published';

const props = defineProps<{ page: ManualLayerPage; locale: string }>();
const baseURL = useRuntimeConfig().app.baseURL;

/** A docs page's route, when it is published; a page the layer holds keeps the reader's locale, the rest of the tree is English only. */
function routeFor(docPath: string, hash: string): string | undefined {
  if (!docPath.endsWith('.md') || (MANUAL_PUBLISHED !== null && !MANUAL_PUBLISHED.includes(docPath))) return undefined;
  const slug = docSlug(docPath);
  const localePrefix = props.locale !== 'en' && MANUAL_LAYER_DOC_PATHS.includes(docPath) ? `${props.locale}/` : '';
  return `${baseURL}${localePrefix}docs${slug === '' ? '' : `/${slug}`}${hash}`;
}

const html = computed(() => renderManual(props.page.source, { docPath: props.page.docPath, baseURL, routeFor }).html);
</script>

<template>
  <!-- The site's `.doc-body` prose (assets/css/main.css), in a column of readable measure; a manual page shows its own title. -->
  <article class="manual-layer-page mx-auto w-full max-w-3xl px-6 py-12" :data-manual-layer="MANUAL_LAYER_VERSION" :lang="page.locale">
    <p v-if="page.fallback" class="manual-layer-fallback mb-6 rounded border border-edge bg-surface px-4 py-3 text-sm text-warn" data-manual-layer-fallback>{{ manualLayerText('notTranslated', locale) }}</p>
    <!-- eslint-disable-next-line vue/no-v-html — this layer's own build-time markdown, never visitor input -->
    <div class="doc-body manual-layer-body" v-html="html" />
    <p class="manual-layer-version mt-10 font-mono text-xs text-ink-faint">{{ manualLayerText('fromLayer', locale).replace('{version}', MANUAL_LAYER_VERSION) }}</p>
  </article>
</template>
