<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
/**
 * The docs version switcher of this site's /docs hub: Production, Staging, Development, each naming the openmixer
 * branch and revision its tree was built from (the pins, read by nuxt.config.ts through scripts/docs-channels.mjs).
 * The pages of the trees carry the same switcher, written into them by scripts/docs-versions.mjs from the same
 * messages. This hub is the production one, so Production is the current version here.
 */
type Version = { name: 'production' | 'staging' | 'devel'; released: boolean; branch: string; revision: string; path: string };
const { t } = useI18n();
const sitePath = useSitePath();
const config = useRuntimeConfig();
/** Production is this hub in the reader's language; staging and devel are their trees' hubs, in English only. */
const versions = computed(() =>
  (config.public.docsVersions as Version[]).map((v) => ({ ...v, href: withSiteBase(config.app.baseURL, sitePath(v.path)) })),
);
</script>

<template>
  <nav :aria-label="t('docsVersions.label')" class="border-b border-edge bg-surface/60">
    <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-6 py-2 text-sm">
      <span class="text-ink-faint">{{ t('docsVersions.label') }}</span>
      <a
        v-for="v in versions"
        :key="v.name"
        :href="v.href"
        :data-omx-version="v.name"
        :aria-current="v.released ? 'page' : undefined"
        :title="t('docsVersions.built', { branch: v.branch, revision: v.revision })"
        :class="v.released ? 'font-semibold text-ink underline' : 'text-accent hover:underline'"
      >{{ t(`docsVersions.channels.${v.name}`) }}</a>
    </div>
  </nav>
</template>
