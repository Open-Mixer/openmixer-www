<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
/**
 * omx-strip's groups and its order, from app/data/omx-strip.json (read from omx-plugins' generated parameter page).
 * The groups are tables of their parameters; the EQ's 32 bands share one parameter shape and list their defaults.
 * The order is the rule of omx-plugins docs/chain-order-positions.md: the stages sorted by (position, declared index),
 * computed here, never stored: the calculator and the list of every run order both derive from it.
 */
import strip from '~/data/omx-strip.json';

const { t } = useI18n();
const stages = strip.stages;
const m = stages.length;

/** The run order of a set of positions: each read clamped to 0..m-1, sorted by (position, declared index). */
function runOrder(pos: number[]): number[] {
  return stages
    .map((_, i) => ({ i, p: Math.min(m - 1, Math.max(0, Math.round(pos[i] ?? i))) }))
    .sort((a, b) => a.p - b.p || a.i - b.i)
    .map((x) => x.i);
}

const positions = ref<number[]>(stages.map((_, i) => i));
const run = computed(() => runOrder(positions.value).map((i) => stages[i]));
const reset = () => (positions.value = stages.map((_, i) => i));

/** Every permutation of the stages, in lexicographic order, with the canonical positions that select it. */
const every = computed(() => {
  const out: { run: string; positions: string }[] = [];
  const walk = (prefix: number[], rest: number[]) => {
    if (!rest.length) {
      const pos = new Array<number>(m);
      prefix.forEach((stage, place) => (pos[stage] = place));
      out.push({ run: prefix.map((i) => stages[i]).join(' → '), positions: pos.join(' ') });
      return;
    }
    rest.forEach((r) => walk([...prefix, r], rest.filter((x) => x !== r)));
  };
  walk([], stages.map((_, i) => i));
  return out;
});
const combinations = m ** m;

const range = (p: { min: string; max: string; unit: string }) => `${p.min} … ${p.max}${p.unit ? ` ${p.unit}` : ''}`;
const sourceUrl = (commit: string) => `https://github.com/${strip.source.repo}/blob/${commit}/${strip.source.path}`;
</script>

<template>
  <div class="space-y-6">
    <div v-for="g in strip.groups" :key="g.key" class="space-y-3">
      <h4 class="font-display text-base font-semibold text-ink">{{ g.key }}</h4>
      <p>{{ t(`docsZynthian.omxStrip.groups.${g.key}`) }}</p>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.name') }}</th>
              <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.symbol') }}</th>
              <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.range') }}</th>
              <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.default') }}</th>
              <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.values') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in g.params" :key="p.symbol">
              <td class="border border-edge px-3 py-2">{{ p.name }}</td>
              <td class="border border-edge px-3 py-2 font-mono">{{ p.symbol }}</td>
              <td class="border border-edge px-3 py-2 font-mono">{{ range(p) }}</td>
              <td class="border border-edge px-3 py-2 font-mono">{{ p.default }}</td>
              <td class="border border-edge px-3 py-2">{{ p.values }}</td>
            </tr>
            <tr v-for="p in g.band ?? []" :key="p.symbol">
              <td class="border border-edge px-3 py-2">{{ p.name }}</td>
              <td class="border border-edge px-3 py-2 font-mono">{{ p.symbol }}</td>
              <td class="border border-edge px-3 py-2 font-mono">{{ range(p) }}</td>
              <td class="border border-edge px-3 py-2">{{ t('docsZynthian.omxStrip.perBand') }}</td>
              <td class="border border-edge px-3 py-2">{{ p.values }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <details v-if="g.bands" class="rounded border border-edge px-4 py-3">
        <summary class="cursor-pointer text-ink">{{ t('docsZynthian.omxStrip.bandsSummary', { n: g.bands.length }) }}</summary>
        <div class="mt-3 overflow-x-auto">
          <table class="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.bandCols.band') }}</th>
                <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.bandCols.type') }}</th>
                <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.bandCols.freq') }}</th>
                <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.bandCols.gain') }}</th>
                <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.bandCols.q') }}</th>
                <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.bandCols.on') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="b in g.bands" :key="b.band">
                <td class="border border-edge px-3 py-2 font-mono">{{ b.band }}</td>
                <td class="border border-edge px-3 py-2">{{ b.type }}</td>
                <td class="border border-edge px-3 py-2 font-mono">{{ b.freq }}</td>
                <td class="border border-edge px-3 py-2 font-mono">{{ b.gain }}</td>
                <td class="border border-edge px-3 py-2 font-mono">{{ b.q }}</td>
                <td class="border border-edge px-3 py-2 font-mono">{{ b.on }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </div>

    <h4 id="omx-strip-order" class="pt-2 font-display text-base font-semibold text-ink">{{ t('docsZynthian.omxStrip.order.title') }}</h4>
    <p>{{ t('docsZynthian.omxStrip.order.rule') }}</p>
    <p>{{ t('docsZynthian.omxStrip.order.count', { orders: every.length, combinations }) }}</p>
    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.name') }}</th>
            <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.symbol') }}</th>
            <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.range') }}</th>
            <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.omxStrip.cols.default') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in strip.positions" :key="p.symbol">
            <td class="border border-edge px-3 py-2">{{ p.name }}</td>
            <td class="border border-edge px-3 py-2 font-mono">{{ p.symbol }}</td>
            <td class="border border-edge px-3 py-2 font-mono">{{ range(p) }}</td>
            <td class="border border-edge px-3 py-2 font-mono">{{ p.default }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p>{{ t('docsZynthian.omxStrip.order.move') }}</p>
    <p>{{ t('docsZynthian.omxStrip.order.unchanged') }}</p>

    <div class="space-y-3 rounded border border-edge px-4 py-4">
      <p class="text-ink">{{ t('docsZynthian.omxStrip.order.tryIt') }}</p>
      <div class="flex flex-wrap gap-4">
        <label v-for="(s, i) in stages" :key="s" class="flex flex-col gap-1 text-sm">
          <span>{{ s }}</span>
          <select v-model.number="positions[i]" class="rounded border border-edge bg-surface px-2 py-1 font-mono text-ink">
            <option v-for="v in m" :key="v" :value="v - 1">{{ v - 1 }}</option>
          </select>
        </label>
      </div>
      <p class="font-mono text-ink">{{ run.join(' → ') }}</p>
      <button type="button" class="text-sm text-accent hover:underline" @click="reset">{{ t('docsZynthian.omxStrip.order.reset') }}</button>
    </div>

    <details class="rounded border border-edge px-4 py-3">
      <summary class="cursor-pointer text-ink">{{ t('docsZynthian.omxStrip.order.everySummary', { n: every.length }) }}</summary>
      <p class="mt-3 text-sm">{{ t('docsZynthian.omxStrip.order.everyIntro', { stages: stages.join(' ') }) }}</p>
      <ol class="mt-3 grid gap-x-6 gap-y-1 font-mono text-xs sm:grid-cols-2">
        <li v-for="(o, i) in every" :key="o.run">{{ i + 1 }}. {{ o.run }} <span class="text-ink-faint">({{ o.positions }})</span></li>
      </ol>
    </details>

    <p>{{ t('docsZynthian.omxStrip.order.today', { max: strip.order.max, id: strip.order.id }) }}</p>
    <p class="text-sm">
      <a :href="sourceUrl(strip.source.groups)" class="text-accent hover:underline">{{ t('docsZynthian.omxStrip.source.groups') }}</a>
      ·
      <a :href="sourceUrl(strip.source.positions)" class="text-accent hover:underline">{{ t('docsZynthian.omxStrip.source.positions') }}</a>
      ·
      <a :href="`https://github.com/${strip.source.repo}/pull/${strip.source.specPr}`" class="text-accent hover:underline">{{ t('docsZynthian.omxStrip.source.spec') }}</a>
    </p>
  </div>
</template>
