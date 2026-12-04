<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
/**
 * The Zynthian book's contents, in reading order: seven parts, the instrument chapters first, every page of
 * the book under each. The pages and the
 * versions come from app/data/zynthian-book.json, which the book's generator writes with the pages themselves
 * (public/docs/zynthian/book/); nothing here is typed by hand, and a page the generator wrote is always listed.
 */
import book from '~/data/zynthian-book.json';

const { t } = useI18n();
const href = (slug: string) => `/docs/zynthian/book/${slug}.html`;
</script>

<template>
  <section id="book" class="border-b border-edge">
    <div class="mx-auto max-w-4xl px-6 py-16">
      <SectionHead eyebrow="00" :title="t('docsZynthian.book.title')" />
      <p class="text-base leading-relaxed text-ink-dim">{{ t('docsZynthian.book.intro') }}</p>
      <p v-if="book.banner" class="mt-4 border-2 border-amber-600 p-2 font-semibold text-amber-700">{{ book.banner }}</p>
      <ol class="mt-8 space-y-8">
        <li v-for="(part, i) in book.parts" :key="part.id">
          <h3 class="font-display text-lg font-semibold text-ink">{{ i + 1 }}. {{ t(`docsZynthian.book.parts.${part.id}`) }}</h3>
          <p v-if="part.id === 'try'" class="mt-1 text-sm text-ink-dim">
            <a href="#install" class="underline">{{ t('docsZynthian.book.installHere') }}</a>
          </p>
          <ul class="mt-2 grid gap-1 sm:grid-cols-2">
            <li v-for="page in part.pages" :key="page.slug">
              <a :href="href(page.slug)" class="text-accent underline-offset-2 hover:underline">{{ page.title }}</a>
            </li>
          </ul>
        </li>
      </ol>
      <p class="mt-8 text-sm text-ink-dim">
        {{ t('docsZynthian.book.pack') }}
        <a :href="book.pack['tar.zst']" class="underline">tar.zst</a> ·
        <a :href="book.pack.zip" class="underline">zip</a>
      </p>
      <p class="mt-2 text-sm text-ink-dim">{{ t('docsZynthian.book.english') }}</p>
    </div>
  </section>
</template>
