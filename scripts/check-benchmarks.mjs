#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Validates every benchmark run (benchmarks/runs/*.json, and the before-run documents of benchmarks/before-377/) and
// checks what a schema cannot. The /benchmarks page is generated from these files, so a run that fails here never
// reaches the site.
//
// ONE schema: benchmarks/schema/omx-bench.v1.schema.json is the harness's own file (plugin-hostd
// bench/schema/omx-bench.v1.schema.json), copied byte for byte; schema/SOURCE.json names the commit it was copied from
// and its sha256, and the check refuses a schema whose bytes are not that sha256. Nothing is stripped from a harness
// document to make it pass (gate, repeat_state, output, process_set stay). The harness's file is compiled without
// Ajv's strictTypes (it states a type once on the property, not again in each conditional branch); every other
// strict rule holds.
//
// Every run is held to:
//   - its file name is its id, the id names the machine class, the id's day is a real day
//   - no scenario measured twice, a maximum not below its average, a chain only on plugin-hostd, a median inside its
//     own spread, recover_ms only on plugin-hostd
// and a run of the current harness also to (the benchmark review of the published runs, F11-F15, F23-F25):
//   - every ok row measured over at least 3 repeats
//   - one repeat count in the document, unless the document names the runs it was composed from (composed_from)
//   - a machine model that names the machine (no "Default string", no "To be filled by O.E.M.")
//   - no package "not packaged": every version comes from a channel
//   - the channel the packages came from (channel)
//   - every ok row carries the gate's verdict, and an unstable verdict names its reasons
//   - unsupported rows at most 10 % of the run (a run whose plugins were absent is not a run)
//
// LEGACY: benchmarks/legacy-runs.json names, one by one, the runs measured with the superseded harness, dated on or
// before its cutoff. They validate against schema/omx-bench.v1.legacy.schema.json and are held to the first list only.
// The check prints them by name on every run, refuses a legacy entry dated after the cutoff or with no file, and
// refuses one that passes every rule of the current harness (it is not legacy and leaves the list). The page shows a
// legacy run under a banner that says so.
//
// Usage: node scripts/check-benchmarks.mjs [benchmarks-dir]     Exit 0 clean, 1 on any finding.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] ?? resolve(here, '../benchmarks'));

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const problems = [];

// ---- the one schema, byte-identical to the harness's
const schemaBytes = readFileSync(resolve(dir, 'schema/omx-bench.v1.schema.json'));
const sourcePath = resolve(dir, 'schema/SOURCE.json');
if (!existsSync(sourcePath)) problems.push('schema/SOURCE.json is missing: the schema names no harness commit and sha256');
else {
  const src = readJson(sourcePath);
  const sha = createHash('sha256').update(schemaBytes).digest('hex');
  if (src.sha256 !== sha) problems.push(`schema/omx-bench.v1.schema.json is not the harness's file: sha256 ${sha}, SOURCE.json names ${src.sha256} (${src.repo} ${src.commit})`);
}
const harnessAjv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, allowUnionTypes: true });
addFormats(harnessAjv);
const validate = harnessAjv.compile(JSON.parse(schemaBytes.toString('utf8')));
const legacyAjv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
addFormats(legacyAjv);
const legacySchemaPath = resolve(dir, 'schema/omx-bench.v1.legacy.schema.json');
const validateLegacy = existsSync(legacySchemaPath) ? legacyAjv.compile(readJson(legacySchemaPath)) : null;

// ---- the legacy list
const legacyPath = resolve(dir, 'legacy-runs.json');
const legacy = existsSync(legacyPath) ? readJson(legacyPath) : { cutoff: '00000000', runs: [] };
const legacyIds = new Set(legacy.runs ?? []);
if (legacyIds.size && !validateLegacy) problems.push('legacy-runs.json names runs and schema/omx-bench.v1.legacy.schema.json is missing');

/** The findings for a row whose spread does not bracket its own figures. */
function spreadProblems(who, row, spread) {
  const out = [];
  for (const [k, [lo, hi]] of Object.entries(spread ?? {})) {
    if (lo > hi) out.push(`${who}: spread of ${k} runs backwards`);
    else if (row[k] != null && (row[k] < lo || row[k] > hi)) out.push(`${who}: ${k} ${row[k]} is outside its spread [${lo}, ${hi}]`);
  }
  return out;
}

const NOT_A_NAME = /Default string|To be filled/i;

/** What the current harness must hold that a legacy run need not: one line per finding. */
function currentHarnessProblems(file, run) {
  const out = [];
  const rows = run.scenarios ?? [];
  for (const s of rows) {
    const who = `${file}: ${s.id} ${s.host} ${s.mode ?? ''} ${s.rate}/${s.frames}`;
    if (s.status === 'ok' && (s.repeats ?? 1) < 3) out.push(`${who}: measured over ${s.repeats ?? 1} repeat(s), fewer than 3`);
    if (s.status === 'ok' && !s.gate) out.push(`${who}: carries no gate verdict`);
    if (s.gate?.verdict === 'unstable' && !(s.gate.reasons ?? []).length) out.push(`${who}: the gate says unstable and names no reason`);
    for (const [k, v] of Object.entries(s.software ?? {})) if (String(v).includes('not packaged')) out.push(`${who}: ${k} is "${v}", not from a channel`);
  }
  const repeats = new Set(rows.filter((s) => s.status === 'ok').map((s) => s.repeats ?? 1));
  if (repeats.size > 1 && !run.composed_from) out.push(`${file}: rows measured over ${[...repeats].sort().join(' and ')} repeats in one document, and it names no composed_from`);
  if (NOT_A_NAME.test(run.machine?.model ?? '')) out.push(`${file}: machine.model "${run.machine.model}" does not name the machine`);
  for (const [k, v] of Object.entries(run.software ?? {})) if (String(v ?? '').includes('not packaged')) out.push(`${file}: ${k} is "${v}", not from a channel`);
  if (!run.channel) out.push(`${file}: names no channel the packages came from`);
  const unsupported = rows.filter((s) => s.status === 'unsupported').length;
  if (rows.length && unsupported / rows.length > 0.1) out.push(`${file}: ${unsupported} of ${rows.length} rows are unsupported, above 10 %`);
  return out;
}

function checkRun(file, run, { isLegacy, where }) {
  const listedDay = String(run?.id ?? '').split('-')[1] ?? '';
  if (isLegacy && listedDay > String(legacy.cutoff)) {
    problems.push(`${file}: listed as legacy but dated after the cutoff ${legacy.cutoff}; a run of the current harness meets every rule`);
    return;
  }
  const v = isLegacy ? validateLegacy : validate;
  if (!v(run)) {
    for (const e of v.errors.slice(0, 20)) problems.push(`${file}: ${e.instancePath || '/'} ${e.message}`);
    return;
  }
  if (file !== `${run.id}.json`) problems.push(`${file}: the file name is not the run id ${run.id}`);
  const [klass, day] = run.id.split('-');
  if (klass !== run.machine.class) problems.push(`${file}: the id names class ${klass}, the machine is ${run.machine.class}`);
  const iso = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`;
  if (Number.isNaN(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) {
    problems.push(`${file}: the id's day ${day} is not a calendar day`);
  }
  for (const a of [...(run.add_times?.cold ?? []), ...(run.add_times?.warm ?? [])]) {
    const who = `${file}: add time ${a.host} ${a.mode} ${a.plugins} plugins`;
    problems.push(...spreadProblems(who, { median_ms: a.median_ms }, { median_ms: [a.min_ms, a.max_ms] }));
  }
  for (const i of run.instruments ?? []) {
    problems.push(...spreadProblems(`${file}: instrument ${i.name} ${i.host} ${i.notes}`, i, i.spread));
  }
  const q = run.qualification;
  if (q && q.qualified_in_process != null) {
    const sum = q.qualified_in_process + q.qualified_isolated + q.crashed + q.hung + q.refused + q.unmeasured + (q.no_pin ?? 0);
    if (sum !== q.plugins) problems.push(`${file}: qualification classes add up to ${sum}, not ${q.plugins} plugins`);
  }
  const seen = new Set();
  for (const s of run.scenarios) {
    const axes = [s.pool_max, s.audio_cores, s.thread_pool, s.polyphony, s.upstream].map((x) => x ?? '');
    const key = [s.id, s.host, s.rate, s.frames, s.mode ?? '', (s.plugins ?? []).length, s.stress ?? '', ...axes].join('|').replace(/\|+$/, '');
    if (seen.has(key)) problems.push(`${file}: scenario ${key} is measured twice`);
    seen.add(key);
    if (s.dsp_load_avg != null && s.dsp_load_max != null && s.dsp_load_max < s.dsp_load_avg) {
      problems.push(`${file}: ${s.id} ${s.host}: dsp_load_max is below dsp_load_avg`);
    }
    if (['chain', 'chain-add', 'pool', 'pool-add', 'plan', 'auto'].includes(s.mode) && s.host !== 'H2') problems.push(`${file}: ${s.id} ${s.host}: only H2 runs a chain`);
    if (s.mode === 'shared-process' && s.host !== 'H1' && s.host !== 'H3') problems.push(`${file}: ${s.id} ${s.host}: only H1 and H3 run every plugin in one process`);
    // A row measured over several repeats says what the repeats did: xruns and the spread of every
    // measure it spread. A figure outside its own spread, or a row with no xruns, is not a median.
    if (s.status === 'ok' && (s.repeats ?? 1) > 1 && (s.xruns == null || !s.spread?.xruns)) {
      problems.push(`${file}: ${s.id} ${s.host} ${s.mode ?? ''}: measured over ${s.repeats} repeats and records no xruns with their spread`);
    }
    problems.push(...spreadProblems(`${file}: ${s.id} ${s.host} ${s.mode ?? ''}`, s, s.spread));
    if (s.host !== 'H2' && s.recover_ms != null) problems.push(`${file}: ${s.id} ${s.host}: only H2 recovers, the others lose the host`);
  }
  const current = currentHarnessProblems(file, run);
  if (!isLegacy) problems.push(...current);
  else {
    if (current.length === 0 && validate(run)) problems.push(`${file}: listed as legacy and meets every rule of the current harness: take it off legacy-runs.json`);
  }
  if (where === 'before-377' && isLegacy) problems.push(`${file}: a before-377 document is never legacy`);
}

function readDir(sub) {
  const path = resolve(dir, sub);
  return existsSync(path) ? readdirSync(path).filter((f) => f.endsWith('.json')).sort() : [];
}

const files = readDir('runs');
if (files.length === 0) problems.push('benchmarks/runs/ holds no run');
const seenIds = new Set();

for (const [sub, list] of [['runs', files], ['before-377', readDir('before-377')]]) {
  for (const file of list) {
    let run;
    try {
      run = readJson(resolve(dir, sub, file));
    } catch (e) {
      problems.push(`${file}: not valid JSON: ${e.message}`);
      continue;
    }
    if (sub === 'runs') seenIds.add(run?.id);
    checkRun(file, run, { isLegacy: sub === 'runs' && legacyIds.has(run?.id), where: sub });
  }
}

for (const id of legacyIds) if (!seenIds.has(id)) problems.push(`legacy-runs.json names ${id}, and runs/ holds no such run`);

if (problems.length) {
  for (const p of problems) console.error(`check-benchmarks: ${p}`);
  process.exit(1);
}
if (legacyIds.size) console.log(`check-benchmarks: ${legacyIds.size} legacy run(s), measured with the superseded harness and shown under its banner: ${[...legacyIds].join(', ')}`);
console.log(`check-benchmarks: ${files.length} run(s) valid`);
