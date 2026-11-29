<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
/**
 * The route component of every page the layer owns (modules/manual-layer.ts gives each page
 * its own route to this file). It finds the page by the route's path, in the consumer's locale
 * when the consumer has @nuxtjs/i18n, and renders it inside the consumer's own layout.
 */
import { manualLayerPageForRoute } from '#manual-layer';

const route = useRoute();
const nuxtApp = useNuxtApp();
const i18n = nuxtApp.$i18n as { locale: { value: string } } | undefined;
const locale = computed(() => i18n?.locale.value ?? 'en');
// The locale prefix (`/ca`) is the consumer's routing, not part of the page's route.
const path = computed(() => route.path.replace(/^\/[a-z]{2}(?=\/docs\/)/, ''));
const page = computed(() => manualLayerPageForRoute(path.value, locale.value));

if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: `The manual layer has no page at ${path.value}`, fatal: true });
}

useHead(() => ({ title: `OpenMixer — ${page.value?.title ?? 'Manual'}` }));
</script>

<template>
  <ManualLayerPage v-if="page" :page="page" :locale="locale" />
</template>
