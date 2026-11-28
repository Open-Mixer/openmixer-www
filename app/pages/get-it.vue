<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
const { t } = useI18n();
const sitePath = useSitePath();
const testingFedora = [
  'sudo dnf config-manager setopt "openmixer-testing*.enabled=1"',
  'sudo dnf upgrade',
];
const testingDebian = [
  'sudo sed -i "s/^Enabled: no$/Enabled: yes/" /etc/apt/sources.list.d/openmixer-testing.sources',
  'sudo apt update && sudo apt upgrade',
];
useSeoMeta({
  title: () => t('getIt.seo.title'),
  description: () => t('getIt.seo.description'),
});
</script>

<template>
  <div>
    <PageHero
      :eyebrow="t('getIt.hero.eyebrow')"
      :title="t('getIt.hero.title')"
      :lede="t('getIt.hero.lede')"
    />

    <section class="border-b border-edge">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead :eyebrow="t('getIt.install.eyebrow')" :title="t('getIt.install.title')" />
        <InstallSteps />
      </div>
    </section>

    <section class="border-b border-edge">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead :eyebrow="t('getIt.channels.eyebrow')" :title="t('getIt.channels.title')" />
        <p class="mb-6 text-sm leading-relaxed text-ink-dim">{{ t('getIt.channels.lede') }}</p>
        <div class="grid gap-5 md:grid-cols-3">
          <Slab :title="t('getIt.channels.production.title')" :tag="t('getIt.channels.production.tag')">
            <p>{{ t('getIt.channels.production.text') }}</p>
          </Slab>
          <Slab :title="t('getIt.channels.staging.title')" :tag="t('getIt.channels.staging.tag')">
            <p>{{ t('getIt.channels.staging.text') }}</p>
          </Slab>
          <Slab :title="t('getIt.channels.devel.title')" :tag="t('getIt.channels.devel.tag')">
            <p>{{ t('getIt.channels.devel.text') }}</p>
          </Slab>
        </div>
        <p class="mt-8 mb-3 text-sm text-ink-dim">{{ t('getIt.channels.testingFedora') }}</p>
        <CodeBlock :lines="testingFedora" />
        <p class="mt-6 mb-3 text-sm text-ink-dim">{{ t('getIt.channels.testingDebian') }}</p>
        <CodeBlock :lines="testingDebian" />
        <p class="mt-6 text-sm leading-relaxed text-ink-faint">{{ t('getIt.channels.back') }}</p>
      </div>
    </section>

    <section>
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead :eyebrow="t('getIt.before.eyebrow')" :title="t('getIt.before.title')" />
        <div class="grid gap-5 sm:grid-cols-2">
          <Slab :title="t('getIt.gettingStarted.title')" :tag="t('getIt.gettingStarted.tag')">
            <p>
              {{ t('getIt.gettingStarted.text') }}
            </p>
            <p>
              <NuxtLink :to="sitePath('/docs/getting-started')" class="text-accent hover:underline">{{ t('getIt.gettingStarted.link') }}</NuxtLink>
            </p>
          </Slab>
          <Slab :title="t('getIt.limitations.title')" :tag="t('getIt.limitations.tag')">
            <p>
              {{ t('getIt.limitations.text') }}
            </p>
            <p>
              <NuxtLink :to="sitePath('/features')" class="text-accent hover:underline">{{ t('getIt.limitations.link') }}</NuxtLink>
            </p>
          </Slab>
        </div>
      </div>
    </section>
  </div>
</template>
