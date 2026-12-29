<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
/**
 * The Zynthian book's contents, in reading order: what it is, then the book's parts, which follow the uses Zynthian
 * itself presents (each with its numeral and its chapters numbered in reading order, from the generator's one order
 * source), then the evidence. A part's opening paragraph is this site's own, in both languages. The parts on how to adopt
 * the work and what comes after it are not listed: the series they plan is closed; their pages stay at their address. The pages and the
 * versions come from app/data/zynthian-book.json, which the book's generator writes with the pages themselves
 * (public/docs/zynthian/book/).
 */
import book from '~/data/zynthian-book.json';

const { t } = useI18n();
const href = (slug: string) => `/docs/zynthian/book/${slug}.html`;
/** A page of the contents: a chapter carries its number in reading order, a chapter folder's other pages are `sub`. */
type Page = { slug: string; title: string; n?: number; sub?: boolean };
/** A section: the book's parts carry their numeral. */
type Part = { id: string; title: string; numeral?: string; pages: Page[] };
const CLOSED = ['adopt', 'coming'];
const parts = (book.parts as Part[]).filter((p) => !CLOSED.includes(p.id));
const INTROS = ['keys', 'samples', 'effects', 'screen', 'snapshots'];
</script>

<template>
  <section id="book" class="border-b border-edge">
    <div class="mx-auto max-w-4xl px-6 py-16">
      <SectionHead eyebrow="00" :title="t('docsZynthian.book.title')" />
      <p class="text-base leading-relaxed text-ink-dim">{{ t('docsZynthian.book.intro') }}</p>
      <p v-if="book.banner" class="mt-4 border-2 border-amber-600 p-2 font-semibold text-amber-700">{{ book.banner }}</p>
      <ol class="mt-8 space-y-8">
        <li v-for="part in parts" :key="part.id">
          <h3 class="font-display text-lg font-semibold text-ink">
            <template v-if="part.numeral">{{ t('docsZynthian.book.part', { n: part.numeral }) }} · </template>{{ t(`docsZynthian.book.parts.${part.id}`) }}
          </h3>
          <p v-if="INTROS.includes(part.id)" class="mt-1 text-sm leading-relaxed text-ink-dim">{{ t(`docsZynthian.book.intros.${part.id}`) }}</p>
          <ul class="mt-2 grid gap-1 sm:grid-cols-2">
            <li v-for="page in part.pages" :key="page.slug" :class="{ 'pl-6 text-sm': page.sub }">
              <a :href="href(page.slug)" class="text-accent underline-offset-2 hover:underline"><span v-if="page.n" class="font-mono">{{ page.n }}. </span>{{ page.title }}</a>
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
      <p class="mt-4 font-mono text-xs leading-relaxed text-ink-faint">{{ t('docsZynthian.book.footer') }}</p>
    </div>
  </section>
</template>
