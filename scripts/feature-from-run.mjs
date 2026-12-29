#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
//
// The Pi 5 benchmark card, content/features/pi-bench.yml, generated from the newest published set of the current
// harness on the Pi 5 (benchmarks/runs/rpi5-*.json not named by benchmarks/legacy-runs.json, the documents of one
// package set read as one, as the page reads them: benchmarkModel.ts benchSets). Nothing on the card is typed: every
// figure, version and the channel are read from the set, so a card cannot quote a run the page does not show, or mix
// two modes in one sentence.
//
//   node scripts/feature-from-run.mjs            write content/features/pi-bench.yml
//   node scripts/feature-from-run.mjs --verify   the committed card is what the runs give (exit 1 otherwise)
//   ... --root <dir>                             the site checkout to read and write (default: this one)
//
// With no run of the current harness on the Pi 5 the card is SHELVED (kept in its record, shown on no page), its
// proof empty: no figure is sold until a run measured it. With one, per rate of the set: the headline set (cvl16, the
// 16 LV2 plugins every host runs; else cvc16, else cvp16) at its smallest buffer, plugin-hostd in its best headline
// placement (auto, else chain-add, else pool) against mod-host and jalv, DSP load and PSS; an unstable or failed cell
// is said as such, never as a figure; a rate that ran on no sound card names its driver (the dummy driver has no
// hardware clock, so its xruns and loads are not the card's).
// `npm run benchmarks:feature` writes the card and regenerates the feature data the pages read (gen-features.mjs).

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { jackOf, latestSetPerClass } from '../app/utils/benchmarkModel.ts';

const HEADLINE_SETS = ['cvl16', 'cvc16', 'cvp16'];
const H2_MODES = ['auto', 'chain-add', 'pool'];
const MODE_WORDS = {
  en: { auto: 'placed by the daemon', 'chain-add': 'added into one chain', pool: 'in a shared pool' },
  ca: { auto: 'ubicat pel dimoni', 'chain-add': 'afegit en una sola cadena', pool: 'en un pool compartit' },
};

/** The newest set of the current harness on the Pi 5 (the documents of one package set, read as one), or null. */
export function newestCurrentRun(root) {
  const legacyFile = join(root, 'benchmarks/legacy-runs.json');
  const legacy = new Set(existsSync(legacyFile) ? JSON.parse(readFileSync(legacyFile, 'utf8')).runs : []);
  const runs = readdirSync(join(root, 'benchmarks/runs'))
    .filter((f) => f.startsWith('rpi5-') && f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(root, 'benchmarks/runs', f), 'utf8')))
    .filter((r) => !legacy.has(r.id));
  return latestSetPerClass(runs).get('rpi5') ?? null;
}

/** The documents of a set, newest first (a single run is its own). */
const idsOf = (run) => run.ids ?? [run.id];

const num = (n, lang) => (lang === 'ca' ? String(n).replace('.', ',') : String(n));

/** One cell as text, or what it was instead of a figure. */
function cellText(s, lang) {
  if (!s) return lang === 'en' ? 'not measured' : "no s'ha mesurat";
  if (s.status !== 'ok') return lang === 'en' ? s.status : s.status === 'failed' ? 'ha fallat' : 'no és compatible';
  if (s.gate?.verdict === 'unstable') return lang === 'en' ? 'unstable' : 'inestable';
  const pss = s.pss_mb_total ?? s.rss_mb;
  return `${num(s.dsp_load_avg, lang)} %, ${num(pss, lang)} MB`;
}

/** The card's proof lines from one run. */
export function proofOf(run) {
  const set = HEADLINE_SETS.find((id) => run.scenarios.some((s) => s.id === id));
  if (!set) return [];
  const rows = run.scenarios.filter((s) => s.id === set && (s.stress ?? 'none') === 'none' && s.audio_cores == null && (s.thread_pool ?? 'pin') === 'pin');
  const rates = [...new Set(rows.map((s) => s.rate))].sort((a, b) => a - b);
  const sw = run.software;
  const withLine = `plugin-hostd ${sw['plugin-hostd']}, omx-clap-host ${sw['omx-clap-host']}, mod-host ${sw['mod-host']}, jalv ${sw.jalv}, channel ${run.channel?.name}`;
  const out = [];
  for (const rate of rates) {
    const at = rows.filter((s) => s.rate === rate);
    const frames = Math.min(...at.map((s) => s.frames));
    const cell = (host, mode) => at.find((s) => s.frames === frames && s.host === host && (mode === undefined || s.mode === mode)) ?? null;
    const mode = H2_MODES.find((m) => cell('H2', m)) ?? 'auto';
    const n = (at[0].plugins ?? []).length;
    const khz = rate / 1000;
    const doc = (cell('H2', mode) ?? at[0]).source ?? run.id;
    const jack = jackOf(run, rate);
    const driver = jack && jack.driver !== 'alsa' ? { en: `, on the ${jack.driver} driver`, ca: `, amb el controlador ${jack.driver}` } : { en: '', ca: '' };
    out.push({
      kind: 'bench',
      rate: `${khz} kHz, ${frames} frames`,
      figure: true,
      with: withLine,
      en: `${n} plugins at ${khz} kHz, ${frames} frames, run ${doc}${driver.en}: plugin-hostd ${MODE_WORDS.en[mode]} ${cellText(cell('H2', mode), 'en')}; mod-host ${cellText(cell('H3'), 'en')}; jalv ${cellText(cell('H4'), 'en')}. DSP load, then PSS.`,
      ca: `${n} plugins a ${num(khz, 'ca')} kHz, ${frames} mostres, execució ${doc}${driver.ca}: plugin-hostd ${MODE_WORDS.ca[mode]} ${cellText(cell('H2', mode), 'ca')}; mod-host ${cellText(cell('H3'), 'ca')}; jalv ${cellText(cell('H4'), 'ca')}. Càrrega de DSP i després PSS.`,
    });
  }
  return out;
}

/** The whole record, from the run (or from its absence). */
export function cardRecord(run) {
  const head = { id: 'pi-bench', title: 'Measured on a Pi 5', manual: [], public: false };
  if (!run) {
    return {
      ...head,
      shelved: true,
      surfaces: { libraries: { state: 'coming' }, zynthian: { state: 'coming' }, console: { state: 'none' } },
      detail: '/benchmarks',
      card: {
        en: { title: 'Measured on a Pi 5', line: 'The same plugins on plugin-hostd, mod-host and jalv, read from the newest run of the benchmarks page.', text: 'Shown once a run of the current harness is published: every figure of this card is generated from that run.' },
        ca: { title: 'Mesurat en una Pi 5', line: "Els mateixos plugins a plugin-hostd, mod-host i jalv, llegits de l'execució més nova de la pàgina de mesuraments.", text: "Es mostra quan es publiqui una execució del banc de proves actual: cada xifra d'aquesta targeta es genera a partir d'aquella execució." },
      },
      proof: [],
    };
  }
  const v = `plugin-hostd ${run.software['plugin-hostd']}`;
  const ids = [...idsOf(run)].sort().join(', ');
  const one = idsOf(run).length === 1;
  return {
    ...head,
    surfaces: { libraries: { state: 'released', version: v }, zynthian: { state: 'released', version: v }, console: { state: 'none' } },
    detail: '/benchmarks',
    card: {
      en: { title: 'Measured on a Pi 5', line: `The same plugins on plugin-hostd, mod-host and jalv, from the ${one ? 'run' : 'runs'} of ${v} on the benchmarks page.`, text: `Every figure of this card is generated from ${one ? 'run' : 'the runs'} ${ids}: packages from the ${run.channel?.name} channel, the median of the repeats of each cell. None is typed.` },
      ca: { title: 'Mesurat en una Pi 5', line: `Els mateixos plugins a plugin-hostd, mod-host i jalv, de ${one ? "l'execució" : 'les execucions'} de ${v} de la pàgina de mesuraments.`, text: `Cada xifra d'aquesta targeta es genera a partir de ${one ? "l'execució" : 'les execucions'} ${ids}: paquets del canal ${run.channel?.name}, la mediana de les repeticions de cada cel·la. Cap no s'escriu a mà.` },
    },
    proof: proofOf(run),
  };
}

export function render(root) {
  return `# SPDX-License-Identifier: GPL-3.0-or-later\n# Generated by scripts/feature-from-run.mjs from benchmarks/runs/: never edit by hand.\n${stringify(cardRecord(newestCurrentRun(root)), { lineWidth: 0 })}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--root');
  const root = resolve(i >= 0 ? args[i + 1] : join(dirname(fileURLToPath(import.meta.url)), '..'));
  const file = join(root, 'content/features/pi-bench.yml');
  const text = render(root);
  if (args.includes('--verify')) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
      console.error('feature-from-run: content/features/pi-bench.yml is not what benchmarks/runs/ gives: run `npm run benchmarks:feature` (it regenerates the feature data too)');
      process.exit(1);
    }
    console.log('feature-from-run: content/features/pi-bench.yml is generated from the runs');
  } else {
    writeFileSync(file, text);
    console.log('feature-from-run: wrote content/features/pi-bench.yml');
  }
}
