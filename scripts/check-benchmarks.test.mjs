// SPDX-License-Identifier: GPL-3.0-or-later
// Proves the benchmark check passes the committed runs, refuses each kind of bad file, and that
// the page's derivations (latest per class, side-by-side rows, isolation figures, chains versus
// processes ratios) compute from the data. Run: node --test scripts/

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  acceptance, barPercent, barScale, beforeAfter, benchSets, compareRows, failingRows, families, jackOf, latestPerClass, latestSetPerClass, legacyReasons,
  lowestBuffers, pssPerWorker, repeatsOf, sameDayRuns, show, spreadOf, stressRows, stripLines, variantKey, variants,
} from '../app/utils/benchmarkModel.ts';
import { cardRecord, proofOf } from './feature-from-run.mjs';
import { cardProblems } from './gen-features.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts/check-benchmarks.mjs');
const runFile = (id) => JSON.parse(readFileSync(join(root, `benchmarks/runs/${id}.json`), 'utf8'));
const first = runFile('rpi5-20261102-1');
const example = runFile('rpi5-20261102-2');
const NAME = 'rpi5-20261102-2.json';

const committedLegacy = JSON.parse(readFileSync(join(root, 'benchmarks/legacy-runs.json'), 'utf8'));
/**
 * A copy of benchmarks/ in a temp dir holding only the given runs; returns the check's result. `legacy` names the runs
 * the temp legacy-runs.json lists: by default every given file the committed list names.
 */
function check(runs, { legacy, before = {}, schema } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bench-'));
  cpSync(join(root, 'benchmarks/schema'), join(dir, 'schema'), { recursive: true });
  if (schema) writeFileSync(join(dir, 'schema/omx-bench.v1.schema.json'), schema);
  mkdirSync(join(dir, 'runs'));
  for (const [name, run] of Object.entries(runs)) writeFileSync(join(dir, 'runs', name), typeof run === 'string' ? run : JSON.stringify(run));
  if (Object.keys(before).length) {
    mkdirSync(join(dir, 'before-377'));
    for (const [name, run] of Object.entries(before)) writeFileSync(join(dir, 'before-377', name), JSON.stringify(run));
  }
  const ids = legacy ?? Object.values(runs).map((r) => r?.id).filter((id) => committedLegacy.runs.includes(id));
  writeFileSync(join(dir, 'legacy-runs.json'), JSON.stringify({ cutoff: committedLegacy.cutoff, runs: ids }));
  return spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
}

/** A run of the current harness that meets every rule: the positive control of every refusal below. */
const freshRow = (o = {}) => ({
  id: 'cvc16', title: '16 plugins', host: 'H2', mode: 'auto', rate: 48000, frames: 128, plugins: Array.from({ length: 16 }, (_, i) => `p${i}`),
  dsp_load_avg: 6.5, dsp_load_max: 8.1, samples: 60, rss_mb: 70, add_ms: 900, recover_ms: null, status: 'ok', note: '', repeats: 3, xruns: 0,
  spread: { dsp_load_avg: [6.1, 6.9], xruns: [0, 0] }, gate: { verdict: 'pass', reasons: [] }, processes: 2, pss_mb_total: 60, pss_split: { daemon: 2, workers: 58 },
  cycle_end_p99: 1800, misses_per_hour: 0, ...o,
});
const fresh = {
  schema: 'omx-bench/1', id: 'rpi5-20261210-1',
  machine: { class: 'rpi5', model: 'Raspberry Pi 5 Model B Rev 1.0', cpu: 'Cortex-A76', cores: 4, ram_mb: 4096, os: 'Debian 13', kernel: '6.18', governor: 'performance', hostname: 'zynthian' },
  software: { 'plugin-hostd': '0.24.0', 'omx-clap-host': '0.38.1', 'mod-host': '0.10.9-1', jalv: '1.6.9-1', jack: '1.9.22' },
  channel: { name: 'staging' }, harness: { commit: 'abcdef1' }, window_s: 60, warmup_s: 5,
  jack: { driver: 'alsa', device: 'hw:Pro', priority: 70, periods: 3 },
  scenarios: [
    freshRow(),
    freshRow({ host: 'H3', mode: 'shared-process', dsp_load_avg: 8.4, dsp_load_max: 9, spread: { dsp_load_avg: [8, 9], xruns: [0, 0] }, pss_split: undefined, processes: 1, pss_mb_total: 110 }),
    freshRow({ host: 'H4', mode: undefined, dsp_load_avg: 9.2, dsp_load_max: 10, spread: { dsp_load_avg: [9, 10], xruns: [0, 0] }, pss_split: undefined, processes: 16, pss_mb_total: 340 }),
  ],
};
const FRESH = 'rpi5-20261210-1.json';
const freshWith = (patch) => ({ ...fresh, ...patch });
const freshRows = (...rows) => ({ ...fresh, scenarios: [...fresh.scenarios, ...rows] });
const withScenario = (patch) => ({ ...example, scenarios: [...example.scenarios, { ...example.scenarios[0], ...patch }] });

test('the committed runs pass', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(readdirSync(join(root, 'benchmarks/runs')).length >= 1);
});

test('refusals', () => {
  const cases = {
    'a file name that is not the id': [{ 'other.json': example }, 'not the run id'],
    'a class that disagrees with the id': [{ [NAME]: { ...example, machine: { ...example.machine, class: 'desk' } } }, 'names class rpi5'],
    'a day that does not exist': [{ 'rpi5-20261342-1.json': { ...fresh, id: 'rpi5-20261342-1' } }, 'not a calendar day'],
    'a wrong schema id': [{ [NAME]: { ...example, schema: 'omx-bench/2' } }, 'schema'],
    'a scenario measured twice': [{ [NAME]: withScenario({}) }, 'measured twice'],
    'an ok scenario with no load': [{ [NAME]: withScenario({ host: 'H3', dsp_load_avg: undefined }) }, 'dsp_load_avg'],
    'an unsupported scenario with no reason': [{ [NAME]: withScenario({ host: 'H3', status: 'unsupported', dsp_load_avg: undefined }) }, 'note'],
    'a maximum below its average': [{ [NAME]: withScenario({ host: 'H3', dsp_load_avg: 5, dsp_load_max: 4 }) }, 'below dsp_load_avg'],
    'a chain on a host that has none': [{ [NAME]: withScenario({ host: 'H3', mode: 'chain' }) }, 'only H2 runs a chain'],
    'a field the schema does not know': [{ [NAME]: withScenario({ host: 'H3', speed: 1 }) }, 'additional properties'],
    'a median outside its own spread': [{ [NAME]: withScenario({ host: 'H3', dsp_load_avg: 30, spread: { dsp_load_avg: [1, 2], xruns: [0, 0] }, xruns: 0 }) }, 'outside its spread'],
    'a spread that runs backwards': [{ [NAME]: withScenario({ host: 'H3', spread: { dsp_load_avg: [9, 1], xruns: [0, 0] }, xruns: 0 }) }, 'runs backwards'],
    'a repeated row that records no xruns': [{ [NAME]: withScenario({ host: 'H3', xruns: undefined, spread: { dsp_load_avg: [1, 30] } }) }, 'records no xruns'],
    'an xrun median above the highest repeat': [{ [NAME]: withScenario({ host: 'H3', xruns: 5, spread: { xruns: [0, 1] } }) }, 'xruns 5 is outside'],
    'an add time outside its range': [{ [NAME]: { ...example, add_times: { warm: [{ host: 'H3', mode: 'shared-process', plugins: 2, median_ms: 90, min_ms: 40, max_ms: 50, repeats: 3 }] } } }, 'outside its spread'],
    'qualification classes that do not add up': [{ [NAME]: { ...example, qualification: { ...example.qualification, crashed: example.qualification.crashed + 1 } } }, 'add up to'],
    'a file that is not JSON': [{ [NAME]: '{' }, 'not valid JSON'],
    'no run at all': [{}, 'holds no run'],
  };
  for (const [name, [runs, expected]] of Object.entries(cases)) {
    const r = check(runs);
    assert.equal(r.status, 1, `${name}: ${r.stdout}`);
    assert.match(r.stderr, new RegExp(expected), name);
  }
});

const sc = (o) => ({ id: 'x', title: 'X', rate: 48000, frames: 256, status: 'ok', ...o });
const run = (scenarios, id = 'rpi5-20261102-2', klass = 'rpi5') => ({ ...example, id, machine: { ...example.machine, class: klass }, scenarios });

test('a row may name its nice value, and only as a nice value', () => {
  const withNice = (nice) => ({ ...example, scenarios: [{ ...example.scenarios[0], nice }, ...example.scenarios.slice(1)] });
  assert.equal(check({ [NAME]: withNice(19) }).status, 0);
  const r = check({ [NAME]: withNice(20) });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /nice/);
});

test('the committed run states what was measured', () => {
  const find = (id, host, mode) => example.scenarios.find((s) => s.id === id && s.host === host && s.mode === mode);
  // The headline figures, read from the committed run: H2 chain, H3, H1 shared.
  assert.deepEqual([find('cvp24', 'H2', 'chain').dsp_load_avg, find('cvp24', 'H2', 'chain').pss_mb_total], [12.48, 65.8]);
  assert.deepEqual([find('cvp24', 'H3', 'shared-process').dsp_load_avg, find('cvp24', 'H3', 'shared-process').pss_mb_total], [15.02, 109.4]);
  assert.deepEqual([find('cvp24', 'H1', 'shared-process').dsp_load_avg, find('cvp24', 'H1', 'shared-process').pss_mb_total], [15.31, 64.6]);
  assert.equal(find('cvp24', 'H1', 'shared-process').software['omx-clap-core'], '0.26.3');
  assert.equal(find('cvp24', 'H2', 'chain').software['omx-clap-core'], '0.26.4');
  assert.deepEqual(spreadOf(find('cvp24', 'H2', 'individual'), 'xruns'), [0, 21]);
});

test('every row is kept: variants and rows hold the failures and the xruns', () => {
  assert.deepEqual(families(example).map((f) => f.id), ['cvp24', 'cvp24-lv2', 'tp10']);
  assert.deepEqual(variants(example, 'cvp24').map(variantKey), ['H2|chain-add', 'H2|chain', 'H2|individual', 'H1|shared-process', 'H3|shared-process']);
  const [row] = compareRows(example, 'cvp24');
  assert.equal(Object.keys(row.cells).length, 5);
  assert.equal(row.stress, 'none');
  // The first run of the day holds the failed chains; they are rows, not gaps.
  const [firstRow] = compareRows(first, 'cvp24');
  assert.equal(firstRow.cells['H2|chain'].status, 'failed');
  assert.equal(show(row.cells['H2|chain'].dsp_load_avg), '12.48');
  assert.ok(barScale(compareRows(example, 'cvp24')) >= 18);
  assert.equal(barPercent(12, 24), 50);
  assert.equal(barPercent(null, 24), 0);
});

test('acceptance: a failed row and a row with an xrun in any repeat fail, and none is dropped', () => {
  assert.deepEqual(acceptance(sc({ xruns: 0, spread: { xruns: [0, 0] } })), { pass: true, reasons: [] });
  assert.deepEqual(acceptance(sc({ xruns: 0, spread: { xruns: [0, 21] } })).reasons, ['xruns']);
  assert.deepEqual(acceptance(sc({ status: 'failed', note: 'x' })).reasons, ['failed']);
  assert.equal(acceptance(sc({ status: 'unsupported', note: 'LV2 only' })).pass, true);
  const rows = failingRows(sameDayRuns([first, example], example));
  const keys = rows.map((r) => `${r.runId} ${r.scenario.id} ${r.scenario.host} ${r.scenario.mode} ${r.reasons}`);
  assert.ok(keys.includes('rpi5-20261102-2 cvp24 H2 individual xruns'));
  assert.ok(keys.includes('rpi5-20261102-1 cvp24 H2 chain failed'));
  assert.ok(keys.includes('rpi5-20261102-1 cvp24-lv2 H2 individual xruns'));
  assert.equal(rows.filter((r) => r.reasons.includes('failed')).length, 6);
  // The rows of the run that passed are not in the list.
  assert.ok(!keys.includes('rpi5-20261102-2 cvp24 H2 chain'));
});

test('stress rows: none in this run, and a stressed row is found when there is one', () => {
  assert.deepEqual(stressRows(example), []);
  assert.equal(stressRows(run([sc({ host: 'H2', stress: 'cpu', dsp_load_avg: 1 }), sc({ host: 'H1', stress: 'none', dsp_load_avg: 1 })])).length, 1);
});

test('the latest run of each class wins, by day then sequence, and the same day is kept together', () => {
  const runs = [run([], 'rpi5-20261026-2'), run([], 'rpi5-20261026-10'), run([], 'rpi5-20261001-99'), run([], 'desk-20260101-1', 'desk')];
  const latest = latestPerClass(runs);
  assert.equal(latest.get('rpi5').id, 'rpi5-20261026-10');
  assert.equal(latest.get('desk').id, 'desk-20260101-1');
  assert.equal(latest.has('ci'), false);
  assert.deepEqual(sameDayRuns(runs, runs[1]).map((r) => r.id), ['rpi5-20261026-10', 'rpi5-20261026-2']);
});

test('lowest buffer: the smallest frames with no xrun in any repeat, from the rows alone', () => {
  const row = (host, frames, xr, extra = {}) => ({
    id: 'f', title: 'F', host, rate: 48000, frames, status: 'ok', repeats: 3, xruns: 0, spread: { xruns: xr }, ...extra,
  });
  const run = {
    ...example,
    scenarios: [
      row('H1', 64, [0, 4]), // median 0 but a repeat had xruns: not clean
      row('H1', 128, [0, 0]),
      row('H1', 256, [0, 0]),
      row('H3', 256, [0, 0]),
      row('H3', 512, [0, 0]),
      row('H4', 256, [0, 3]),
      { id: 'f', title: 'F', host: 'H2', mode: 'pool', rate: 48000, frames: 256, status: 'unsupported', note: 'no pool here' },
    ],
  };
  const [g] = lowestBuffers(run);
  const by = (k) => g.lines.find((l) => l.host.key === k).cell;
  assert.equal(by('H1').frames, 128);
  assert.equal(by('H1').ms, (128 / 48000) * 1000);
  assert.equal(by('H1').vsModHost, 2);
  assert.equal(by('H1').vsJalv, null);
  assert.equal(by('H3').frames, 256);
  assert.deepEqual(by('H4'), { kind: 'none', smallest: 256, ms: (256 / 48000) * 1000 });
  assert.deepEqual(by('H2|pool'), { kind: 'unsupported', note: 'no pool here' });
  assert.equal(by('H2|auto').kind, 'absent');
});

test('lowest buffer: derived from the committed run, modes of plugin-hostd apart', () => {
  const [g] = lowestBuffers(example);
  assert.equal(g.family, 'cvp24');
  const by = (k) => g.lines.find((l) => l.host.key === k).cell;
  assert.equal(by('H2|chain-add').frames, 256);
  assert.equal(by('H2|auto').kind, 'absent'); // the legacy run measured no default placement
  assert.equal(g.lines.find((l) => l.host.key === 'H2|individual'), undefined); // the heavy mode is out of the headline
  assert.equal(by('H4').kind, 'absent');
});

test('the current harness: a run that meets every rule passes, and each rule refuses its fault', () => {
  const ok = check({ [FRESH]: fresh });
  assert.equal(ok.status, 0, ok.stderr);
  const cases = {
    'an ok row under 3 repeats': [freshWith({ scenarios: fresh.scenarios.map((r) => ({ ...r, repeats: 1, spread: undefined })) }), 'fewer than 3'],
    'mixed repeats with no composed_from': [freshRows(freshRow({ id: 'cvc8', repeats: 5 })), 'names no composed_from'],
    'a firmware placeholder for a machine name': [freshWith({ machine: { ...fresh.machine, model: 'Default string Default string' } }), 'does not name the machine'],
    'a package not from a channel': [freshWith({ software: { ...fresh.software, 'mod-host': '0.10.6-595-g6c1cdd8 (not packaged)' } }), 'not from a channel'],
    'no channel': [freshWith({ channel: undefined }), 'names no channel'],
    'an ok row with no gate': [freshRows(freshRow({ id: 'cvc8', gate: undefined })), 'no gate verdict'],
    'an unstable gate with no reason': [freshRows(freshRow({ id: 'cvc8', gate: { verdict: 'unstable', reasons: [] } })), 'names no reason'],
    'unsupported rows above 10 %': [freshRows(freshRow({ id: 'tp10', status: 'unsupported', note: 'absent', dsp_load_avg: null, dsp_load_max: null })), 'above 10 %'],
    'a field the harness schema does not know': [freshRows(freshRow({ id: 'cvc8', speed: 1 })), 'additional properties'],
  };
  for (const [name, [run, expected]] of Object.entries(cases)) {
    const r = check({ [FRESH]: run });
    assert.equal(r.status, 1, `${name}: ${r.stdout}`);
    assert.match(r.stderr, new RegExp(expected), name);
  }
  // composed_from makes the mixed repeat counts lawful, and only that.
  assert.equal(check({ [FRESH]: { ...freshRows(freshRow({ id: 'cvc8', repeats: 5, spread: { xruns: [0, 0] } })), composed_from: ['a', 'b'] } }).status, 0);
});

test('one schema: a byte that is not the harness file is refused', () => {
  const bytes = readFileSync(join(root, 'benchmarks/schema/omx-bench.v1.schema.json'), 'utf8');
  const r = check({ [FRESH]: fresh }, { schema: `${bytes}\n` });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not the harness's file/);
});

test('legacy: listed runs are named, never silently exempted, and the list cannot grow past the cutoff', () => {
  const named = check({ [NAME]: example });
  assert.equal(named.status, 0, named.stderr);
  assert.match(named.stdout, /legacy run\(s\).*rpi5-20261102-2/);
  // The same legacy run, off the list, meets the current rules no more than it did.
  const unlisted = check({ [NAME]: example }, { legacy: [] });
  assert.equal(unlisted.status, 1);
  // A run of the current harness put on the list: dated after the cutoff, and meeting every rule.
  const listed = check({ [FRESH]: fresh }, { legacy: ['rpi5-20261210-1'] });
  assert.equal(listed.status, 1);
  assert.match(listed.stderr, /after the cutoff/);
  const ghost = check({ [NAME]: example }, { legacy: ['rpi5-20261102-2', 'rpi5-20261101-9'] });
  assert.match(ghost.stderr, /holds no such run/);
});

test('before-377 documents are held to every rule of a run', () => {
  assert.equal(check({ [FRESH]: fresh }, { before: { 'rpi5-20261205-1.json': { ...fresh, id: 'rpi5-20261205-1' } } }).status, 0);
  const r = check({ [FRESH]: fresh }, { before: { 'rpi5-20261205-1.json': { ...fresh, id: 'rpi5-20261205-1', channel: undefined } } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /names no channel/);
});

test('acceptance: an unstable row fails with its own reason and draws no bar', () => {
  const u = sc({ host: 'H2', mode: 'chain', dsp_load_avg: 50, xruns: 0, spread: { xruns: [0, 0] }, gate: { verdict: 'unstable', reasons: ['output twin'] } });
  assert.deepEqual(acceptance(u).reasons, ['unstable']);
  const r = run([u, sc({ host: 'H3', dsp_load_avg: 10 })]);
  assert.equal(barScale(compareRows(r, 'x')), 10);
});

test('plugin-hostd placements: auto first, and the headline lines are auto, chain-add and pool', () => {
  const modes = ['individual', 'pool', 'plan', 'chain', 'chain-add', 'auto'];
  const r = run(modes.map((mode) => sc({ host: 'H2', mode, dsp_load_avg: 1 })));
  assert.deepEqual(variants(r, 'x').map((v) => v.mode), ['auto', 'chain-add', 'chain', 'plan', 'pool', 'individual']);
  const [g] = lowestBuffers(run(modes.map((mode) => sc({ host: 'H2', mode, dsp_load_avg: 1, xruns: 0 }))));
  assert.deepEqual(g.lines.map((l) => l.host.key), ['H1', 'H2|auto', 'H2|chain-add', 'H2|pool', 'H3', 'H4']);
});

test('the shown run: the newest of the current harness over any legacy one', () => {
  const legacyNewer = { ...run([], 'rpi5-20261230-1'), legacy: true };
  const current = run([], 'rpi5-20261210-1');
  assert.equal(latestPerClass([legacyNewer, current]).get('rpi5').id, 'rpi5-20261210-1');
  assert.equal(latestPerClass([legacyNewer]).get('rpi5').id, 'rpi5-20261230-1');
  assert.deepEqual(repeatsOf(run([sc({ repeats: 1 }), sc({ repeats: 3 })])), { low: 1, high: 3 });
});

test('strips and the #377 before/after are read from the rows', () => {
  const r = run([
    sc({ id: 'strip16', host: 'H0', dsp_load_avg: 3, us_per_lane: 5 }),
    sc({ id: 'strip16', host: 'H2', mode: 'pool', dsp_load_avg: 4, processes: 3, pss_split: { workers: 40 } }),
    sc({ id: 'strip16', host: 'H2', mode: 'auto', dsp_load_avg: 4.2 }),
    sc({ id: 'cvc16', host: 'H2', mode: 'chain', dsp_load_avg: 6 }),
  ]);
  const [l] = stripLines(r);
  assert.equal(l.instances, 16);
  assert.equal(l.native.host, 'H0');
  assert.deepEqual(l.hosted.map((h) => h.mode), ['auto', 'pool']);
  assert.equal(pssPerWorker(l.hosted[1]), 20);
  const before = run([sc({ id: 'cvc16', host: 'H2', mode: 'chain', dsp_load_avg: 7 }), sc({ id: 'cvc16', host: 'H2', mode: 'pool', dsp_load_avg: 8 })]);
  const lines = beforeAfter(r, before);
  assert.deepEqual(lines.map((x) => [x.mode, x.before?.dsp_load_avg ?? null, x.after?.dsp_load_avg ?? null]), [['chain', 7, 6], ['pool', 8, null], ['pool', null, 4]]);
  assert.deepEqual(beforeAfter(r, { ...before, machine: { ...before.machine, class: 'desk' } }), []);
});

test('the Pi 5 card: shelved with no current run, and generated from one that passes the card rules', () => {
  const none = cardRecord(null);
  assert.equal(none.shelved, true);
  assert.deepEqual(none.proof, []);
  assert.deepEqual(cardProblems('pi-bench.yml', none), []);
  const card = cardRecord(fresh);
  assert.equal(card.shelved, undefined);
  assert.deepEqual(cardProblems('pi-bench.yml', card), []);
  const [p] = proofOf(fresh);
  assert.match(p.en, /plugin-hostd placed by the daemon 6.5 %, 60 MB; mod-host 8.4 %, 110 MB; jalv 9.2 %, 340 MB/);
  assert.match(p.with, /channel staging/);
  // An unstable cell is said as such, never as a figure.
  const unstable = { ...fresh, scenarios: fresh.scenarios.map((s, i) => (i === 0 ? { ...s, gate: { verdict: 'unstable', reasons: ['spread'] } } : s)) };
  assert.match(proofOf(unstable)[0].en, /plugin-hostd placed by the daemon unstable;/);
});

test('a set: the documents of one package set on one machine are shown as one, newest first, with the JACK of each rate', () => {
  // The current harness writes one document per rate and scenario group (bench-matrix-1204: fx, zy, pool at 48, 96 and
  // 192 kHz): the page shows the set, not the newest document alone (a pool-add document at 192 kHz would be the whole page).
  const at48 = freshWith({ id: 'rpi5-20261204-1' });
  const at96 = freshWith({ id: 'rpi5-20261205-2', jack: { driver: 'dummy', priority: 70 }, scenarios: fresh.scenarios.map((s) => ({ ...s, rate: 96000, frames: 512 })) });
  const pool = freshWith({ id: 'rpi5-20261205-6', jack: { driver: 'dummy', priority: 70 }, scenarios: [freshRow({ id: 'tp10', mode: 'pool-add', rate: 96000, frames: 512 })] });
  const other = freshWith({ id: 'rpi5-20261207-1', software: { ...fresh.software, 'plugin-hostd': '0.25.0' } });
  const sets = benchSets([pool, at48, other, at96]);
  assert.deepEqual(sets.map((s) => s.ids), [['rpi5-20261207-1'], ['rpi5-20261205-6', 'rpi5-20261205-2', 'rpi5-20261204-1']]);
  const set = sets[1];
  assert.equal(set.id, 'rpi5-20261205-6');
  assert.equal(set.scenarios.length, 7);
  assert.deepEqual(set.jacks.map((j) => [j.rates, j.jack.driver, j.jack.device ?? null]), [[[48000], 'alsa', 'hw:Pro'], [[96000], 'dummy', null]]);
  assert.equal(jackOf(set, 96000)?.driver, 'dummy');
  assert.equal(jackOf(set, 48000)?.device, 'hw:Pro');
  // A failing row of the set is named by its own document, never by the set's newest id.
  const failingSet = benchSets([at48, freshWith({ id: 'rpi5-20261205-9', scenarios: [freshRow({ id: 'tp10', xruns: 2, spread: { xruns: [0, 2] } })] })])[0];
  assert.deepEqual(failingRows([failingSet]).map((f) => f.runId), ['rpi5-20261205-9']);
  assert.equal(set.window_s, 60);
  // A scenario two documents both hold is counted once, from the newer document.
  const twice = benchSets([at48, freshWith({ id: 'rpi5-20261204-2' })]);
  assert.equal(twice[0].scenarios.length, 3);
  // The set shown per class: the newest of the current harness over any legacy set; a legacy run is never set with a current one.
  const legacy = { ...freshWith({ id: 'rpi5-20261230-1' }), legacy: true };
  assert.deepEqual(latestSetPerClass([legacy, at48, at96, pool]).get('rpi5').ids, ['rpi5-20261205-6', 'rpi5-20261205-2', 'rpi5-20261204-1']);
  assert.deepEqual(latestSetPerClass([legacy]).get('rpi5').ids, ['rpi5-20261230-1']);
  // Window and warm-up: one value when every document agrees, else none (the method line says so).
  assert.equal(benchSets([at48, { ...at96, window_s: 10 }])[0].window_s, undefined);
});

test('a legacy banner names what the run lacks, from the run: never a fixed sentence', () => {
  // rpi5-20261202-2 has 3 repeats on every ok row and a gate on each; what it lacks is a channel and two packages built by hand.
  assert.deepEqual(legacyReasons(runFile('rpi5-20261202-2')), [['noChannel', {}], ['notPackaged', { names: 'mod-host, jalv' }]]);
  assert.deepEqual(legacyReasons(runFile('rpi5-20261202-1')).map(([k]) => k), ['noChannel', 'notPackaged', 'fewRepeats']);
  assert.deepEqual(legacyReasons(freshRows(freshRow({ id: 'cvc8', gate: undefined }))).map(([k]) => k), ['noGate']);
  assert.deepEqual(legacyReasons(fresh), []);
  assert.deepEqual(legacyReasons(freshRows(freshRow({ id: 'cvc8', repeats: 5, spread: { xruns: [0, 0] } }))).map(([k]) => k), ['mixedRepeats']);
});

test('the Pi 5 card reads the set: the LV2 headline set of the current harness, and the driver when it is no card', () => {
  const at48 = freshWith({ id: 'rpi5-20261204-1', scenarios: fresh.scenarios.map((s) => ({ ...s, id: 'cvl16' })) });
  const at96 = freshWith({ id: 'rpi5-20261205-2', jack: { driver: 'dummy', priority: 70 }, scenarios: fresh.scenarios.map((s) => ({ ...s, id: 'cvl16', rate: 96000, frames: 512 })) });
  const [set] = benchSets([at48, at96]);
  const proof = proofOf(set);
  assert.equal(proof.length, 2);
  assert.match(proof[0].en, /^16 plugins at 48 kHz, 128 frames, run rpi5-20261204-1: plugin-hostd placed by the daemon 6.5 %, 60 MB/);
  assert.match(proof[1].en, /run rpi5-20261205-2, on the dummy driver: plugin-hostd/);
  assert.doesNotMatch(proof[0].en, /dummy/);
  const card = cardRecord(set);
  assert.deepEqual(cardProblems('pi-bench.yml', card), []);
  assert.match(card.card.en.text, /rpi5-20261204-1, rpi5-20261205-2/);
});
