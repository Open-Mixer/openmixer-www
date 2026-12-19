<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
/**
 * Zynthian with plugin-hostd as its plugin host: what it is, what it changes, how to install and use it, the
 * headline figures and where it stands. The method and every table are in the technical notes this page links.
 */
const { t, locale } = useI18n();
const sitePath = useSitePath();

/** The captures, shared with the note that walks a plugin from its file to these screens. */

const onExisting = [
  'cd /tmp && curl -fsSLO https://www.openmixer.org/deb/openmixer-release.deb',
  'sudo apt install ./openmixer-release.deb',
  'sudo apt update',
  'sudo apt install plugin-hostd omx-clap-host omx-panel omx-plugins plugin-qualify plugin-qualification-records',
  '# the replies in the device\'s language: plugin-hostd-protocol-l10n-<lang>, for example',
  'sudo apt install plugin-hostd-protocol-l10n-ca',
];
const switches = [
  '# the plugin engine: in /zynthian/config/zynthian_envars.sh, then restart the UI',
  'ZYNTHIAN_PLUGIN_ENGINE=plugin-hostd',
  "# MOD-UI's backend",
  'set_modhost_backend.sh plugin-hostd',
  '# plugins in series sharing one worker: in /zynthian/config/plugin-hostd.conf',
  'grouping on',
];

/** A qualify.conf that still names qualification_dir, which plugin-qualify-sync refuses from 0.21.2 on. */
const storeFix = [
  "sudo sed -i '/^qualification_dir /d' /etc/omx/qualify.conf",
  'sudo systemctl start plugin-qualify-sync.service',
];

/** The six repositories webconf's Software Version page switches together, as one shell word list. */
const ZYN_REPOS = 'zynthian-ui zynthian-webconf zyncoder zynthian-sys zynthian-data zynthian-help';
/** Point the six at Open-Mixer's forks and fetch, so webconf lists the testing branches. */
const testPoint = [
  `for r in ${ZYN_REPOS}; do`,
  '  git -C /zynthian/$r remote set-url origin https://github.com/Open-Mixer/$r',
  '  git -C /zynthian/$r fetch origin',
  'done',
];
/** The same switch without webconf: check the branch out in the six, then Zynthian's own update. */
const testShell = [
  'B=plugin-hostd   # or B=tomita-pipewire',
  `for r in ${ZYN_REPOS}; do git -C /zynthian/$r checkout -B $B --track origin/$B; done`,
  '/zynthian/zynthian-sys/scripts/update_zynthian.sh',
];
/** Back to Zynthian's repositories and the branch the Zynthian ran before (tomita here). */
const testBack = [
  'B=tomita   # the branch you ran before: vangelis, tomita, ...',
  `for r in ${ZYN_REPOS}; do`,
  '  git -C /zynthian/$r remote set-url origin https://github.com/zynthian/$r',
  '  git -C /zynthian/$r fetch origin',
  '  git -C /zynthian/$r checkout $B',
  'done',
  '/zynthian/zynthian-sys/scripts/update_zynthian.sh',
];
/** The new settings the plugin-hostd branch adds, all off until set. */
const TEST_OFF = ['pipewire', 'knobBar', 'portable', 'engine'] as const;

/** PipeWire in jack2's place, opt-in (zynthian-sys sbin/zynthian_pipewire.sh); jack2 stays the default. */
const pwEnable = [
  'apt-get install --no-install-recommends pipewire pipewire-jack wireplumber',
  '/zynthian/zynthian-sys/sbin/zynthian_pipewire.sh jack-fix || /zynthian/zynthian-sys/scripts/recipes/install_pipewire-jack.sh',
  '/zynthian/zynthian-sys/sbin/zynthian_pipewire.sh enable',
  'systemctl restart jack2 zynthian',
];
const pwDisable = [
  '/zynthian/zynthian-sys/sbin/zynthian_pipewire.sh disable',
  'systemctl stop zynthian',
  'systemctl restart jack2 a2jmidid',
  'systemctl start zynthian',
];
/** The A/B rows, measured on the Zynthian Pi 5 with an Mbox 2 (zynthian-sys pull request 68, tools/ab/results). */
const PW_ROWS = ['xr256', 'xr128', 'xr96', 'xr192', 'boot', 'hotplug', 'pss', 'dsp', 'latency'] as const;
const PW_GAPS = ['bluetooth', 'latency', 'missing'] as const;
const PW_REFUSES = ['packages', 'fix', 'libjack'] as const;

const poolOptions = [
  '# omx-clap-host: helper threads for the plugins that split their voices into tasks',
  'omx-clap-host --thread-pool=qualified   # the default',
  'omx-clap-host --thread-pool=on',
  'omx-clap-host --thread-pool=off',
];

/** The test plugin's mean block cost with the helper threads off and on, 48 kHz, 256 frames. */
/** The look is one call: every key of zynthian-sys's generated config/ui-looks file; the user interface reads them at start. */
const lookLines = [
  '/zynthian/zynthian-sys/sbin/omx-ui-look.sh vintage   # or: stock',
  'systemctl restart zynthian',
];

const poolRows = [
  { voices: '8', off: '527.9', on: '155.9', gain: '3.4x' },
  { voices: '24', off: '1583.4', on: '418.7', gain: '3.8x' },
  { voices: '48', off: '3335.5', on: '857.9', gain: '3.9x' },
];

const slots = computed(() =>
  (['series', 'parallel', 'mixed', 'strip', 'jalv'] as const).map((k) => ({
    slots: t(`docsZynthian.mixbus.rows.${k}.slots`),
    runs: t(`docsZynthian.mixbus.rows.${k}.runs`),
  })),
);

/** The four spectrum modes, the console's own, as the processor's options list them. */
const RTA_MODES = ['post', 'pre', 'both', 'delta'] as const;
/** The example snapshots the install copies into the bank 001-OpenMixer examples (zynthian-sys examples/). */
const EXAMPLES = ['rack', 'forge', 'stomp', 'strip'] as const;

/** The pull requests prepared for Zynthian, in the order they are to be proposed (one at a time). */
const ENGINE_SERIES = ['guitarix', 'sysGxtape', 'dexed', 'sysDexed', 'uiCategories', 'linuxsampler'] as const;
const SERIES = ['ui1p', 'ui1a', 'ui1b', 'ui1c', 'sysNativeLv2', 'sysSfizz', 'sys2', 'sysPianoteq', 'ui1d', 'ui1e', 'ui17', 'ui2', 'ui3', 'ui4', 'ui5a', 'ui5b', 'sys3', 'webconfLooks', 'ui5c', 'ui5d', 'ui6', 'ui7', 'ui10', 'ui12', 'ui18', 'ui15', 'ui16', 'sys4', 'sys5', 'pwdocs'] as const;
/** The panel additions those pull requests carry. */
const PANEL_ADDITIONS = ['skin', 'tk', 'meters', 'touch', 'rta', 'layouts', 'bars', 'declared', 'pages'] as const;
/** The instrument proof (zynthian-proposal chapter 15): the keys of each list, and the load table's rows at 48 kHz, 256 frames, on the card. */
const INSTR_WORKS = ['notes', 'velocity', 'bend', 'sustain', 'program', 'mpe', 'ump', 'servers'] as const;
const INSTR_GAPS = ['cc', 'program', 'velocity', 'mpe', 'midiout', 'ump', 'bench', 'runs'] as const;
const INSTR_ENGINES = ['native', 'zyn', 'setbfree', 'dexed', 'sfizz', 'pianoteq', 'fluidsynth', 'linuxsampler', 'aeolus', 'waiting', 'gxtape', 'smoke'] as const;
const instrRows = [
  { synth: 'Surge XT', server: 'jack2', avg: '27.1', max: '31.2', xruns: '0', delay: '7.83 ms' },
  { synth: 'Surge XT', server: 'PipeWire', avg: '28.2', max: '41.6', xruns: '2', delay: '7.69 ms' },
  { synth: 'Helm', server: 'jack2', avg: '4.0', max: '5.9', xruns: '0', delay: '9.77 ms' },
  { synth: 'Helm', server: 'PipeWire', avg: '4.9', max: '9.6', xruns: '0', delay: '9.77 ms' },
  { synth: 'Pianoteq', server: 'jack2', avg: '18.4', max: '58.2', xruns: '1', delay: '6.23 ms' },
  { synth: 'Pianoteq', server: 'PipeWire', avg: '18.4', max: '42.7', xruns: '2', delay: '6.23 ms' },
];
/** The jack2 and PipeWire comparison: the load rows (48 kHz / 256 and 96 kHz / 512; avg, max, xruns, delay in ms, jack2 then PipeWire), and the counts of each table. */
const CMP_LOAD = [
  { rate: '48 kHz / 256', synth: 'Surge XT', j: ['27.1', '31.2', '0', '7.83'], p: ['28.2', '41.6', '2', '7.69'] },
  { rate: '', synth: 'Helm', j: ['4.0', '5.9', '0', '9.77'], p: ['4.9', '9.6', '0', '9.77'] },
  { rate: '', synth: 'Pianoteq', j: ['18.4', '58.2', '1', '6.23'], p: ['18.4', '42.7', '2', '6.23'] },
  { rate: '96 kHz / 512', synth: 'Surge XT', j: ['47.4', '52.9', '0', '7.93'], p: ['48.1', '65.0', '2', '9.14'] },
  { rate: '', synth: 'Helm', j: ['6.4', '8.7', '0', '6.73'], p: ['6.1', '17.2', '0', '6.73'] },
  { rate: '', synth: 'Pianoteq', j: ['24.9', '62.0', '7', '6.22'], p: ['19.8', '25.3', '1', '6.22'] },
];
const CMP_SAYS = ['avg', 'delay', 'xruns', 'mem', 'one'] as const;
const CMP_REC = ['play', 'fault', 'place', 'change'] as const;
const cmpCell = (c: string[]) => t(c[2] === '1' ? 'docsZynthian.instruments.cmp.cell1' : 'docsZynthian.instruments.cmp.cell', { avg: dec(c[0]), max: dec(c[1]), x: c[2], d: dec(c[3]) });
const dec = (v: string) => (locale.value === 'ca' ? v.replace('.', ',') : v);
/** What comes next, in the order it lands: today's facts only, a step that is done is deleted, not annotated. */
const COMING = ['production', 'chains', 'placement', 'qualify', 'upstream', 'pipewire', 'pwRound2'] as const;
const OPEN = ['menu', 'listen', 'presets', 'snapshot', 'mixbus'] as const;
/** The headline figures come from the proof in the feature records. */
const { figures } = useFeatureCards();

useSeoMeta({
  title: () => t('docsZynthian.seo.title'),
  description: () => t('docsZynthian.seo.description'),
});
</script>

<template>
  <div>
    <PageHero
      :eyebrow="t('docsZynthian.hero.eyebrow')"
      :title="t('docsZynthian.hero.title')"
      :lede="t('docsZynthian.hero.lede')"
    />

    <ZynthianBook />
    <section id="instruments" class="border-b border-edge bg-surface/40">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="01" :title="t('docsZynthian.instruments.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.instruments.p1') }}</p>
          <p>{{ t('docsZynthian.instruments.p2') }}</p>
          <p>{{ t('docsZynthian.instruments.p3') }}</p>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.instruments.works.title') }}</h3>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in INSTR_WORKS" :key="k">{{ t(`docsZynthian.instruments.works.${k}`) }}</li>
          </ul>
          <p>{{ t('docsZynthian.instruments.works.cc') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s27" />
            <ZynthianShot id="s28" />
            <ZynthianShot id="s29" />
            <ZynthianShot id="s30" />
          </div>
          <p>{{ t('docsZynthian.instruments.pics') }}</p>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.instruments.load.title') }}</h3>
          <p>{{ t('docsZynthian.instruments.load.intro') }}</p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.load.cols.synth') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.load.cols.server') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.load.cols.avg') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.load.cols.max') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.load.cols.xruns') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.load.cols.delay') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in instrRows" :key="r.synth + r.server">
                  <td class="border border-edge px-3 py-2">{{ r.synth }}</td>
                  <td class="border border-edge px-3 py-2">{{ r.server }}</td>
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.avg }}</td>
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.max }}</td>
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.xruns }}</td>
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.delay }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>{{ t('docsZynthian.instruments.load.spikes') }}</p>
          <p>{{ t('docsZynthian.instruments.load.rates') }}</p>
          <p>{{ t('docsZynthian.instruments.load.bench') }}</p>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.instruments.gaps.title') }}</h3>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in INSTR_GAPS" :key="k">{{ t(`docsZynthian.instruments.gaps.${k}`) }}</li>
          </ul>
          <p class="flex flex-wrap gap-x-6">
            <a href="https://github.com/Open-Mixer/omx-clap-core/pull/294" class="text-accent hover:underline">{{ t('docsZynthian.instruments.links.clap') }}</a>
            <a href="https://github.com/Open-Mixer/plugin-hostd/pull/379" class="text-accent hover:underline">{{ t('docsZynthian.instruments.links.hostd') }}</a>
            <a href="https://github.com/Open-Mixer/zynthian-ui/issues/212" class="text-accent hover:underline">{{ t('docsZynthian.instruments.links.bridge') }}</a>
          </p>
          <h3 id="engines" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.instruments.engines.title') }}</h3>
          <p>{{ t('docsZynthian.instruments.engines.intro') }}</p>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in INSTR_ENGINES" :key="k">{{ t(`docsZynthian.instruments.engines.${k}`) }}</li>
          </ul>
          <p>{{ t('docsZynthian.instruments.engines.pictures') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s33" />
            <ZynthianShot id="s34" />
            <ZynthianShot id="s35" />
            <ZynthianShot id="s36" />
            <ZynthianShot id="s37" />
            <ZynthianShot id="s38" />
            <ZynthianShot id="s39" />
            <ZynthianShot id="s40" />
          </div>
        </div>
        <div id="jack2-or-pipewire" class="mt-12 space-y-4 text-base leading-relaxed text-ink-dim">
          <h3 class="font-display text-xl font-semibold text-ink">{{ t('docsZynthian.instruments.cmp.title') }}</h3>
          <p>{{ t('docsZynthian.instruments.cmp.intro') }}</p>
          <h4 class="pt-2 font-display text-base font-semibold text-ink">{{ t('docsZynthian.instruments.cmp.loadTitle') }}</h4>
          <p>{{ t('docsZynthian.instruments.cmp.loadIntro') }}</p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead><tr><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.cols.rate') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.cols.synth') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.cols.jack') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.cols.pw') }}</th></tr></thead>
              <tbody>
                <tr v-for="r in CMP_LOAD" :key="r.rate + r.synth">
                  <td class="border border-edge px-3 py-2 align-top">{{ r.rate }}</td>
                  <td class="border border-edge px-3 py-2 align-top">{{ r.synth }}</td>
                  <td class="border border-edge px-3 py-2 align-top font-mono">{{ cmpCell(r.j) }}</td>
                  <td class="border border-edge px-3 py-2 align-top font-mono">{{ cmpCell(r.p) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>{{ t('docsZynthian.instruments.cmp.hold') }}</p>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in CMP_SAYS" :key="k">{{ t(`docsZynthian.instruments.cmp.says.${k}`) }}</li>
          </ul>
          <h4 class="pt-2 font-display text-base font-semibold text-ink">{{ t('docsZynthian.instruments.cmp.midiTitle') }}</h4>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead><tr><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.mcols.what') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.mcols.jack') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.mcols.pw') }}</th></tr></thead>
              <tbody>
                <tr v-for="n in 8" :key="n"><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.midi.${n}.l`) }}</td><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.midi.${n}.j`) }}</td><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.midi.${n}.p`) }}</td></tr>
              </tbody>
            </table>
          </div>
          <p>{{ t('docsZynthian.instruments.cmp.midiNote') }}</p>
          <div class="max-w-md"><ZynthianShot id="s31" /></div>
          <h4 class="pt-2 font-display text-base font-semibold text-ink">{{ t('docsZynthian.instruments.cmp.setupTitle') }}</h4>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead><tr><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.mcols.what') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.mcols.jack') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.mcols.pw') }}</th></tr></thead>
              <tbody>
                <tr v-for="n in 5" :key="n"><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.setup.${n}.l`) }}</td><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.setup.${n}.j`) }}</td><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.setup.${n}.p`) }}</td></tr>
              </tbody>
            </table>
          </div>
          <p class="font-semibold text-ink">{{ t('docsZynthian.instruments.cmp.jackFA') }}</p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead><tr><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.fcols.f') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.fcols.a') }}</th></tr></thead>
              <tbody>
                <tr v-for="n in 4" :key="n"><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.jf.${n}.f`) }}</td><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.jf.${n}.a`) }}</td></tr>
              </tbody>
            </table>
          </div>
          <p class="font-semibold text-ink">{{ t('docsZynthian.instruments.cmp.pwFA') }}</p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead><tr><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.fcols.f') }}</th><th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.instruments.cmp.fcols.a') }}</th></tr></thead>
              <tbody>
                <tr v-for="n in 5" :key="n"><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.pf.${n}.f`) }}</td><td class="border border-edge px-3 py-2 align-top">{{ t(`docsZynthian.instruments.cmp.pf.${n}.a`) }}</td></tr>
              </tbody>
            </table>
          </div>
          <h4 class="pt-2 font-display text-base font-semibold text-ink">{{ t('docsZynthian.instruments.cmp.recTitle') }}</h4>
          <p class="font-semibold text-ink">{{ t('docsZynthian.instruments.cmp.rec') }}</p>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in CMP_REC" :key="k">{{ t(`docsZynthian.instruments.cmp.recWhy.${k}`) }}</li>
          </ul>
        </div>
      </div>
    </section>

    <section class="border-b border-edge">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="02" :title="t('docsZynthian.what.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.what.p1') }}</p>
          <p>{{ t('docsZynthian.what.p2') }}</p>
        </div>
      </div>
    </section>

    <section class="border-b border-edge bg-surface/40">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="03" :title="t('docsZynthian.changes.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.changes.p1') }}</p>
          <p>{{ t('docsZynthian.changes.p2') }}</p>
          <ZynthianShot id="s6" />
          <p>{{ t('docsZynthian.changes.p3') }}</p>
        </div>
      </div>
    </section>

    <section id="install" class="border-b border-edge">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="04" :title="t('docsZynthian.install.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <h3 class="font-display text-lg font-semibold text-ink">{{ t('docsZynthian.install.image.title') }}</h3>
          <p>{{ t('docsZynthian.install.image.where') }}</p>
          <p>{{ t('docsZynthian.install.image.firstBoot') }}</p>
          <h3 class="pt-4 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.install.existing.title') }}</h3>
          <p>{{ t('docsZynthian.install.existing.p1') }}</p>
          <CodeBlock :lines="onExisting" />
          <p>{{ t('docsZynthian.install.existing.records') }}</p>
          <p>{{ t('docsZynthian.install.existing.p2') }}</p>
          <h3 class="pt-4 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.install.switch.title') }}</h3>
          <p>{{ t('docsZynthian.install.switch.p1') }}</p>
          <CodeBlock :lines="switches" />
          <h3 id="qualification-store" class="pt-4 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.install.store.title') }}</h3>
          <p>{{ t('docsZynthian.install.store.p1') }}</p>
          <CodeBlock :lines="storeFix" />
          <p>{{ t('docsZynthian.install.store.p2') }}</p>
          <h3 id="testing-branch" class="pt-4 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.install.testing.title') }}</h3>
          <p>{{ t('docsZynthian.install.testing.p1') }}</p>
          <ul class="list-disc space-y-2 pl-6">
            <li>{{ t('docsZynthian.install.testing.pipewire') }}</li>
            <li>{{ t('docsZynthian.install.testing.hostd') }}</li>
          </ul>
          <p>{{ t('docsZynthian.install.testing.point') }}</p>
          <CodeBlock :lines="testPoint" />
          <p>{{ t('docsZynthian.install.testing.webconf') }}</p>
          <p>{{ t('docsZynthian.install.testing.refresh') }}</p>
          <p>{{ t('docsZynthian.install.testing.shell') }}</p>
          <CodeBlock :lines="testShell" />
          <p>{{ t('docsZynthian.install.testing.offTitle') }}</p>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in TEST_OFF" :key="k">{{ t(`docsZynthian.install.testing.off.${k}`) }}</li>
          </ul>
          <p>{{ t('docsZynthian.install.testing.packages') }}</p>
          <p>{{ t('docsZynthian.install.testing.back') }}</p>
          <CodeBlock :lines="testBack" />
          <p>{{ t('docsZynthian.install.testing.recipes') }}</p>
        </div>
      </div>
    </section>

    <section id="use" class="border-b border-edge bg-surface/40">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="05" :title="t('docsZynthian.use.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.use.intro') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s1" />
            <ZynthianShot id="s2" />
          </div>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.use.group.title') }}</h3>
          <p>{{ t('docsZynthian.use.group.p1') }}</p>
          <ZynthianShot id="s5" />
          <GroupingFigure name="chain" />
          <p>{{ t('docsZynthian.use.group.p2') }}</p>
          <p><NuxtLink :to="sitePath('/projects/plugin-hostd/groupings')" class="text-accent hover:underline">{{ t('docsZynthian.use.group.more') }}</NuxtLink></p>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.use.strip.title') }}</h3>
          <p>{{ t('docsZynthian.use.strip.p1') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s3" />
            <ZynthianShot id="s32" />
          </div>
          <p>{{ t('docsZynthian.use.strip.p2') }}</p>
          <h3 id="omx-strip" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.omxStrip.title') }}</h3>
          <p>{{ t('docsZynthian.omxStrip.intro') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s23" />
            <ZynthianShot id="s24" />
            <ZynthianShot id="s25" />
            <ZynthianShot id="s26" />
          </div>
          <OmxStripDetail />
          <h3 id="panels" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.panels.title') }}</h3>
          <p>{{ t('docsZynthian.panels.pages') }}</p>
          <p>{{ t('docsZynthian.panels.encoders') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s13" />
            <ZynthianShot id="s14" />
          </div>
          <p>{{ t('docsZynthian.panels.screen') }}</p>
          <p>{{ t('docsZynthian.panels.tk') }}</p>
          <ZynthianShot id="s15" />
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s16" />
            <ZynthianShot id="s17" />
          </div>
          <p>{{ t('docsZynthian.panels.meters') }}</p>
          <p>{{ t('docsZynthian.panels.touch') }}</p>
          <p><a href="https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/openmixer-panels-on-zynthian.md" class="text-accent hover:underline">{{ t('docsZynthian.panels.more') }}</a></p>
          <h3 id="spectrum" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.rta.title') }}</h3>
          <p>{{ t('docsZynthian.rta.p1') }}</p>
          <p>{{ t('docsZynthian.rta.modes.intro') }}</p>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="m in RTA_MODES" :key="m">{{ t(`docsZynthian.rta.modes.${m}`) }}</li>
          </ul>
          <p>{{ t('docsZynthian.rta.choose') }}</p>
          <p>{{ t('docsZynthian.rta.needs') }}</p>
          <p>{{ t('docsZynthian.rta.pictures') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s18" />
            <ZynthianShot id="s19" />
          </div>
          <ZynthianShot id="s20" />
          <h3 id="v5" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.v5.title') }}</h3>
          <p>{{ t('docsZynthian.v5.p1') }}</p>
          <p>{{ t('docsZynthian.v5.p2') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s21" />
            <ZynthianShot id="s22" />
          </div>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.use.restore.title') }}</h3>
          <p>{{ t('docsZynthian.use.restore.p1') }}</p>
          <ZynthianShot id="s7" />
          <p><a href="https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/mixer-strip-on-restore.md" class="text-accent hover:underline">{{ t('docsZynthian.use.restore.more') }}</a></p>
          <h3 id="look" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.look.title') }}</h3>
          <p>{{ t('docsZynthian.look.p1') }}</p>
          <p>{{ t('docsZynthian.look.p2') }}</p>
          <CodeBlock :lines="lookLines" />
          <p>{{ t('docsZynthian.look.p3') }}</p>
          <div class="grid gap-5 sm:grid-cols-2">
            <ZynthianShot id="s8" />
            <ZynthianShot id="s9" />
          </div>
          <p>{{ t('docsZynthian.look.p4') }}</p>
          <div class="grid gap-5 sm:grid-cols-3">
            <ZynthianShot id="s10" />
            <ZynthianShot id="s11" />
            <ZynthianShot id="s12" />
          </div>
          <p>{{ t('docsZynthian.look.p5') }}</p>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.mixbus.title') }}</h3>
          <p>{{ t('docsZynthian.mixbus.p1') }}</p>
          <ol class="list-decimal space-y-2 pl-6">
            <li>{{ t('docsZynthian.mixbus.step1') }}</li>
            <li>{{ t('docsZynthian.mixbus.step2') }}</li>
          </ol>
          <p>{{ t('docsZynthian.mixbus.p2') }}</p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.mixbus.cols.slots') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.mixbus.cols.runs') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in slots" :key="r.slots">
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.slots }}</td>
                  <td class="border border-edge px-3 py-2">{{ r.runs }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>{{ t('docsZynthian.mixbus.p3') }}</p>
          <h3 id="examples" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.examples.title') }}</h3>
          <p>{{ t('docsZynthian.examples.p1') }}</p>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="e in EXAMPLES" :key="e">{{ t(`docsZynthian.examples.${e}`) }}</li>
          </ul>
          <p>{{ t('docsZynthian.examples.needs') }}</p>
          <h3 id="surfaces" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.surfaces.title') }}</h3>
          <p>{{ t('docsZynthian.surfaces.p1') }}</p>
          <p>{{ t('docsZynthian.surfaces.p2') }}</p>
          <p>{{ t('docsZynthian.surfaces.p3') }}</p>
        </div>
        <p class="mt-8 text-base leading-relaxed">
          <NuxtLink :to="sitePath('/technical-notes/from-a-plugin-file-to-a-page')" class="text-accent hover:underline">{{ t('docsZynthian.use.note') }}</NuxtLink>
        </p>
      </div>
    </section>

    <section class="border-b border-edge">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="06" :title="t('docsZynthian.voices.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <h3 class="font-display text-lg font-semibold text-ink">{{ t('docsZynthian.voices.why.title') }}</h3>
          <p>{{ t('docsZynthian.voices.why.p1') }}</p>
          <p>{{ t('docsZynthian.voices.why.p2') }}</p>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.voices.how.title') }}</h3>
          <p>{{ t('docsZynthian.voices.how.p1') }}</p>
          <p>{{ t('docsZynthian.voices.how.p2') }}</p>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.voices.gate.title') }}</h3>
          <p>{{ t('docsZynthian.voices.gate.p1') }}</p>
          <p>{{ t('docsZynthian.voices.gate.p2') }}</p>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.voices.switch.title') }}</h3>
          <p>{{ t('docsZynthian.voices.switch.p1') }}</p>
          <CodeBlock :lines="poolOptions" />
          <ul class="list-disc space-y-2 pl-6">
            <li>{{ t('docsZynthian.voices.switch.qualified') }}</li>
            <li>{{ t('docsZynthian.voices.switch.on') }}</li>
            <li>{{ t('docsZynthian.voices.switch.off') }}</li>
          </ul>
          <h3 class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.voices.measured.title') }}</h3>
          <p>{{ t('docsZynthian.voices.measured.p1') }}</p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.voices.measured.cols.voices') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.voices.measured.cols.off') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.voices.measured.cols.on') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.voices.measured.cols.gain') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in poolRows" :key="r.voices">
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.voices }}</td>
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.off }}</td>
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.on }}</td>
                  <td class="border border-edge px-3 py-2 font-mono">{{ r.gain }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>{{ t('docsZynthian.voices.measured.p2') }}</p>
          <p>{{ t('docsZynthian.voices.measured.p3') }}</p>
          <p>
            <NuxtLink :to="sitePath('/technical-notes/instruments-on-a-pi-5')" class="text-accent hover:underline">{{ t('docsZynthian.voices.measured.more') }}</NuxtLink>
          </p>
        </div>
      </div>
    </section>

    <section id="languages" class="border-b border-edge bg-surface/40">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="07" :title="t('docsZynthian.languages.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.languages.upstream') }}</p>
          <p>{{ t('docsZynthian.languages.codes') }}</p>
          <LanguagesFigure />
          <ZynthianShot id="s4" />
          <p>{{ t('docsZynthian.languages.packs') }}</p>
          <p>{{ t('docsZynthian.languages.review') }}</p>
          <p>{{ t('docsZynthian.languages.plugins') }}</p>
          <p>{{ t('docsZynthian.languages.notYet') }}</p>
        </div>
      </div>
    </section>

    <section id="libraries" class="border-b border-edge">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="08" :title="t('docsZynthian.libraries.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.libraries.p1') }}</p>
          <p>
            <NuxtLink :to="sitePath('/technical-notes/the-libraries-that-read-our-plugins')" class="text-accent hover:underline">{{ t('docsZynthian.libraries.more') }}</NuxtLink>
          </p>
        </div>
      </div>
    </section>

    <section id="pipewire" class="border-b border-edge bg-surface/40">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="09" :title="t('docsZynthian.pipewire.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.pipewire.p1') }}</p>
          <p>{{ t('docsZynthian.pipewire.p2') }}</p>
          <p>{{ t('docsZynthian.pipewire.p3') }}</p>
          <p><a href="#jack2-or-pipewire" class="text-accent hover:underline">{{ t('docsZynthian.pipewire.see') }}</a></p>
          <h3 id="pipewire-switch" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.pipewire.switch.title') }}</h3>
          <p>{{ t('docsZynthian.pipewire.switch.enable') }}</p>
          <CodeBlock :lines="pwEnable" />
          <p>{{ t('docsZynthian.pipewire.switch.debsrc') }}</p>
          <p>{{ t('docsZynthian.pipewire.switch.disable') }}</p>
          <CodeBlock :lines="pwDisable" />
          <p>{{ t('docsZynthian.pipewire.switch.status') }}</p>
          <h3 id="pipewire-refuses" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.pipewire.refuses.title') }}</h3>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in PW_REFUSES" :key="k">{{ t(`docsZynthian.pipewire.refuses.${k}`) }}</li>
          </ul>
          <h3 id="pipewire-measured" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.pipewire.measured.title') }}</h3>
          <p>{{ t('docsZynthian.pipewire.measured.intro') }}</p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">{{ t('docsZynthian.pipewire.measured.cols.what') }}</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">jack2</th>
                  <th class="border border-edge bg-surface-2 px-3 py-2 text-left text-ink">PipeWire</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="k in PW_ROWS" :key="k">
                  <td class="border border-edge px-3 py-2">{{ t(`docsZynthian.pipewire.measured.rows.${k}.what`) }}</td>
                  <td class="border border-edge px-3 py-2">{{ t(`docsZynthian.pipewire.measured.rows.${k}.jack2`) }}</td>
                  <td class="border border-edge px-3 py-2">{{ t(`docsZynthian.pipewire.measured.rows.${k}.pw`) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>{{ t('docsZynthian.pipewire.measured.zynthian') }}</p>
          <p>{{ t('docsZynthian.pipewire.measured.gains') }}</p>
          <h3 id="pipewire-since" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.pipewire.measured.sinceTitle') }}</h3>
          <p>{{ t('docsZynthian.pipewire.measured.codec') }}</p>
          <p>{{ t('docsZynthian.pipewire.measured.eq') }}</p>
          <p>{{ t('docsZynthian.pipewire.measured.transport') }}</p>
          <p>{{ t('docsZynthian.pipewire.measured.fixes') }}</p>
          <h3 id="pipewire-gaps" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.pipewire.gaps.title') }}</h3>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in PW_GAPS" :key="k">{{ t(`docsZynthian.pipewire.gaps.${k}`) }}</li>
          </ul>
          <p>{{ t('docsZynthian.pipewire.default') }}</p>
          <p>
            <a href="https://github.com/Open-Mixer/zynthian-sys/blob/openmixer/docs/pipewire.md" class="text-accent hover:underline">{{ t('docsZynthian.pipewire.more') }}</a>
          </p>
        </div>
      </div>
    </section>

    <section id="midi" class="border-b border-edge">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="10" :title="t('docsZynthian.midi.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.midi.intro') }}</p>
          <h3 id="midi-mpe" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.midi.mpe.title') }}</h3>
          <p>{{ t('docsZynthian.midi.mpe.p1') }}</p>
          <p>{{ t('docsZynthian.midi.mpe.p2') }}</p>
          <p>{{ t('docsZynthian.midi.mpe.p3') }}</p>
          <h3 id="midi-2" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.midi.midi2.title') }}</h3>
          <p>{{ t('docsZynthian.midi.midi2.p1') }}</p>
          <p>{{ t('docsZynthian.midi.midi2.p2') }}</p>
          <p>{{ t('docsZynthian.midi.midi2.p3') }}</p>
          <h3 id="midi-instruments" class="pt-2 font-display text-lg font-semibold text-ink">{{ t('docsZynthian.midi.instruments.title') }}</h3>
          <p>{{ t('docsZynthian.midi.instruments.p1') }}</p>
          <p>{{ t('docsZynthian.midi.instruments.p2') }}</p>
        </div>
      </div>
    </section>


    <section class="border-b border-edge bg-surface/40">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="11" :title="t('docsZynthian.figures.title')" />
        <p class="mb-4 text-base leading-relaxed text-ink-dim">{{ t('docsZynthian.figures.intro') }}</p>
        <ul class="list-disc space-y-3 pl-6 text-base leading-relaxed text-ink-dim">
          <li v-for="f in figures" :key="f.text">
            {{ f.text }}
            <span class="block font-mono text-xs text-ink-faint">{{ f.with }}<template v-if="f.rate"> · {{ f.rate }}</template></span>
          </li>
        </ul>
        <p class="mt-6 flex flex-wrap gap-x-6 text-base leading-relaxed">
          <NuxtLink :to="sitePath('/technical-notes/plugin-hostd-on-a-raspberry-pi-5')" class="text-accent hover:underline">{{ t('docsZynthian.figures.more') }}</NuxtLink>
          <NuxtLink :to="sitePath('/benchmarks')" class="text-accent hover:underline">{{ t('docsZynthian.figures.bench') }}</NuxtLink>
        </p>
        <p class="mt-8 font-mono text-xs leading-relaxed text-ink-faint">{{ t('docsZynthian.figures.footer') }}</p>
      </div>
    </section>

    <section id="status" class="border-b border-edge">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="12" :title="t('docsZynthian.status.title')" />
        <div class="space-y-6 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.status.intro') }}</p>
          <ul class="list-disc space-y-2 pl-6">
            <li v-for="k in OPEN" :key="k">{{ t(`docsZynthian.status.open.${k}`) }}</li>
          </ul>
        </div>
      </div>
    </section>

    <section class="border-b border-edge bg-surface/40">
      <div class="mx-auto max-w-4xl px-6 py-16">
        <SectionHead eyebrow="13" :title="t('docsZynthian.series.title')" />
        <div class="space-y-4 text-base leading-relaxed text-ink-dim">
          <p>{{ t('docsZynthian.series.forks') }}</p>
          <p>{{ t('docsZynthian.series.upstream') }}</p>
          <p>{{ t('docsZynthian.series.proposed') }}</p>
          <ol class="list-decimal space-y-1 pl-6">
            <li v-for="k in SERIES" :key="k">{{ t(`docsZynthian.series.prs.${k}`) }}</li>
          </ol>
          <p>{{ t('docsZynthian.series.enginesIntro') }}</p>
          <ul class="list-disc space-y-1 pl-6">
            <li v-for="k in ENGINE_SERIES" :key="k">{{ t(`docsZynthian.series.engines.${k}`) }}</li>
          </ul>
          <p>{{ t('docsZynthian.series.enginesPh') }}</p>
          <p>{{ t('docsZynthian.series.panelsIntro') }}</p>
          <ul class="list-disc space-y-1 pl-6">
            <li v-for="k in PANEL_ADDITIONS" :key="k">{{ t(`docsZynthian.series.panels.${k}`) }}</li>
          </ul>
          <p>{{ t('docsZynthian.series.ph') }}</p>
          <p class="flex flex-wrap gap-x-6">
            <a href="https://github.com/Open-Mixer/zynthian-ui/tree/openmixer/docs/ph" class="text-accent hover:underline">{{ t('docsZynthian.series.phChapter') }}</a>
            <NuxtLink :to="sitePath('/technical-notes/ph-the-plugin-hostd-engine-on-zynthian')" class="text-accent hover:underline">{{ t('docsZynthian.series.phNote') }}</NuxtLink>
          </p>
        </div>
      </div>
    </section>

    <section id="in-detail" class="border-b border-edge">
      <div class="mx-auto max-w-6xl px-6 py-16">
        <SectionHead eyebrow="14" :title="t('docsZynthian.read.detail')" />
        <p class="mb-8 max-w-3xl text-base leading-relaxed text-ink-dim">{{ t('docsZynthian.read.detailIntro') }}</p>
        <FeatureCards surface="zynthian" full explained-on="/docs/zynthian" />
      </div>
    </section>

    <section id="read-more" class="border-b border-edge bg-surface/40">
      <div class="mx-auto max-w-6xl px-6 py-16">
        <SectionHead eyebrow="15" :title="t('docsZynthian.read.title')" />
        <p class="mb-8 max-w-3xl text-base leading-relaxed text-ink-dim">{{ t('docsZynthian.read.intro') }}</p>
        <FeatureCards surface="zynthian" group="released" />
      </div>
    </section>

    <section id="coming-next">
      <div class="mx-auto max-w-6xl px-6 py-16">
        <SectionHead eyebrow="16" :title="t('docsZynthian.read.coming')" />
        <ol class="mb-8 max-w-3xl list-decimal space-y-2 pl-6 text-base leading-relaxed text-ink-dim">
          <li v-for="k in COMING" :key="k">{{ t(`docsZynthian.coming.${k}`) }}</li>
        </ol>
        <p class="mb-8 max-w-3xl text-base leading-relaxed text-ink-dim">{{ t('docsZynthian.read.comingIntro') }}</p>
        <FeatureCards surface="zynthian" group="coming" />
      </div>
    </section>
  </div>
</template>
