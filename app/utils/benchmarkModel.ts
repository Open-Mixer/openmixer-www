// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * What the /benchmarks page derives from omx-bench/1 runs. Pure functions over the run shape
 * (benchmarks/schema/omx-bench.v1.schema.json), no imports, so `node --test scripts/` runs them
 * as they are. `npm run benchmarks:check` has validated every run before the page is built, so
 * nothing here re-checks it. Every figure is read from a run or computed from two of its
 * figures; none is typed here.
 */

export type HostId = 'H0' | 'H1' | 'H2' | 'H3' | 'H4' | 'H5';
export type MachineClass = 'rpi5' | 'desk' | 'ci';
export type Mode = 'individual' | 'chain' | 'chain-add' | 'pool-add' | 'shared-process' | 'plan' | 'pool' | 'auto';

export interface BenchScenario {
  readonly id: string;
  readonly title: string;
  readonly host: HostId;
  readonly rate: number;
  readonly frames: number;
  readonly plugins?: readonly string[];
  readonly dsp_load_avg?: number | null;
  readonly dsp_load_max?: number | null;
  readonly samples?: number;
  readonly rss_mb?: number | null;
  readonly add_ms?: number | null;
  readonly recover_ms?: number | null;
  readonly mode?: Mode;
  readonly processes?: number;
  readonly rss_mb_total?: number | null;
  readonly pss_mb_total?: number | null;
  readonly cpu_pct?: number | null;
  readonly ctx_switches?: number | null;
  readonly status: 'ok' | 'unsupported' | 'failed';
  readonly note?: string;
  readonly stress?: string;
  readonly nice?: number;
  readonly xruns?: number | null;
  readonly repeats?: number | null;
  readonly jack_clients?: number | null;
  readonly latency_frames?: number | null;
  /** Versions that differ from the run's own, for this row. */
  readonly software?: Readonly<Record<string, string>>;
  /** Per measure, [lowest, highest] over the repeats; the figure beside it is the median. */
  readonly spread?: Readonly<Record<string, readonly [number, number]>>;
  /** The soundness gate's verdict: an unstable row is shown as such, never as a figure. */
  readonly gate?: { readonly verdict: 'pass' | 'unstable'; readonly reasons: readonly string[] };
  /** The end of the cycle against its deadline, in microseconds, and the deadline misses per hour. */
  readonly cycle_end_p50?: number | null;
  readonly cycle_end_p99?: number | null;
  readonly cycle_end_p999?: number | null;
  readonly cycle_end_max?: number | null;
  readonly period_us?: number | null;
  readonly misses_per_hour?: number | null;
  readonly xruns_driver?: number | null;
  readonly xruns_clients?: number | null;
  readonly xruns_log?: number | null;
  /** N of an instances set (strip16, strip96). */
  readonly instances?: number | null;
  readonly us_per_lane?: number | null;
  readonly pss_split?: Readonly<Partial<Record<'daemon' | 'workers' | 'pool' | 'jack' | 'engine', number | null>>>;
  readonly placement_reply?: readonly string[];
  readonly pool_max?: number | null;
  readonly audio_cores?: string | null;
  readonly thread_pool?: 'pin' | 'on' | 'off';
  readonly polyphony?: number | null;
  /** Set by benchSets: the document of the set this row came from. */
  readonly source?: string;
}

export interface AddTime {
  readonly set?: string;
  readonly builds?: string;
  readonly host: HostId;
  readonly mode: Mode;
  readonly plugins: number;
  readonly median_ms: number;
  readonly min_ms: number;
  readonly max_ms: number;
  readonly repeats: number;
}

export interface Instrument {
  readonly name: string;
  readonly host: 'H2' | 'H3' | 'standalone';
  readonly notes: number;
  readonly repeats: number;
  readonly dsp_load_avg: number;
  readonly pss_mb?: number;
  readonly peak_db?: number;
  readonly xruns: number;
  readonly status: 'ok' | 'failed';
  readonly spread: Readonly<Record<string, readonly [number, number]>>;
}

export interface BenchRun {
  readonly schema: 'omx-bench/1';
  readonly id: string;
  readonly machine: {
    readonly class: MachineClass;
    readonly model: string;
    readonly cpu?: string;
    readonly cores?: number;
    readonly ram_mb?: number;
    readonly os: string;
    readonly kernel?: string;
    readonly governor?: string;
  };
  readonly software: Readonly<Record<string, string | null>>;
  /** The channel the packages came from (the current harness refuses a run without one). */
  readonly channel?: { readonly name: string; readonly url?: string };
  readonly window_s?: number;
  readonly warmup_s?: number;
  readonly composed_from?: readonly string[];
  readonly harness?: { readonly commit: string; readonly dirty?: boolean };
  /** Set by the loader from benchmarks/legacy-runs.json: measured with the superseded harness. */
  readonly legacy?: boolean;
  /** The JACK server of every row: driver, device, real-time priority, periods per buffer. */
  readonly jack?: { readonly driver: string; readonly device?: string; readonly priority?: number; readonly periods?: number };
  readonly scenarios: readonly BenchScenario[];
  readonly coverage?: {
    readonly set: string;
    readonly jalv?: number;
    readonly 'mod-host'?: number;
    readonly 'omx-clap-lv2'?: number;
  };
  readonly sources?: readonly string[];
  readonly add_times?: { readonly cold?: readonly AddTime[]; readonly warm?: readonly AddTime[] };
  readonly instruments?: readonly Instrument[];
  readonly profile?: {
    readonly audio_thread_shares: readonly { readonly where: string; readonly cvp24_lv2: string; readonly cvp24: string }[];
  };
  readonly qualification?: {
    readonly plugins: number;
    readonly seconds?: number;
    readonly lv2?: number;
    readonly clap?: number;
    readonly qualified_in_process?: number;
    readonly qualified_isolated?: number;
    readonly crashed?: number;
    readonly hung?: number;
    readonly refused?: number;
    readonly unmeasured?: number;
    readonly no_pin?: number;
    readonly records_package?: string;
    readonly packages_installed?: number;
    readonly packages_verified?: number;
    readonly rates?: readonly number[];
    readonly quanta?: readonly number[];
    readonly suitable?: number;
    readonly unsuitable?: number;
  };
}

export const HOSTS: readonly HostId[] = ['H0', 'H1', 'H2', 'H3', 'H4', 'H5'];
export const CLASSES: readonly MachineClass[] = ['rpi5', 'desk', 'ci'];

/** Run ids are `<class>-<yyyymmdd>-<seq>`: newest is the later day, then the higher sequence. */
export function compareRunIds(a: string, b: string): number {
  const [, dayA = '', seqA = '0'] = a.split('-');
  const [, dayB = '', seqB = '0'] = b.split('-');
  return dayA.localeCompare(dayB) || Number(seqA) - Number(seqB);
}

/**
 * The run each machine class shows: its newest run of the current harness; the newest legacy run only while the class
 * has none (the page puts it under the legacy banner).
 */
export function latestPerClass<R extends BenchRun>(runs: readonly R[]): Map<MachineClass, R> {
  const out = new Map<MachineClass, R>();
  for (const run of runs) {
    const have = out.get(run.machine.class);
    const better = !have || (have.legacy === true && run.legacy !== true)
      || (Boolean(have.legacy) === Boolean(run.legacy) && compareRunIds(run.id, have.id) > 0);
    if (better) out.set(run.machine.class, run);
  }
  return out;
}

/** The JACK server one rate of a set ran on. */
export interface SetJack {
  readonly rates: readonly number[];
  readonly jack: NonNullable<BenchRun['jack']>;
}

/**
 * A set: every document of one package set on one machine and channel, shown as one run. The current harness writes
 * one document per rate and scenario group (fx, zy, pool at 48, 96 and 192 kHz), and the newest document alone is not
 * the measurement. `ids` are the documents, newest first; `id`, `machine` and the method fields are the newest's;
 * `jacks` is the JACK server of each rate, because a rate may have run on another driver than the rest.
 */
export interface BenchSet extends BenchRun {
  readonly ids: readonly string[];
  readonly jacks: readonly SetJack[];
}

/** The key two documents must share to be one set: machine class, legacy or current, channel, package set and model. */
const setKey = (r: BenchRun): string => [r.machine.class, r.legacy ? 'legacy' : 'current', r.channel?.name ?? '', r.machine.model,
  JSON.stringify(Object.entries(r.software).sort(([a], [b]) => a.localeCompare(b)))].join('|');

/** The identity of a row in the harness's own terms (the check refuses a document that holds one twice). */
const scenarioKey = (s: BenchScenario): string => [s.id, s.host, s.rate, s.frames, s.mode ?? '', (s.plugins ?? []).length, s.stress ?? '',
  s.pool_max ?? '', s.audio_cores ?? '', s.thread_pool ?? '', s.polyphony ?? ''].join('|');

/** One value when every document agrees, else none. */
function agreed<T>(values: readonly (T | undefined)[]): T | undefined {
  const set = new Set(values.map((v) => JSON.stringify(v ?? null)));
  return set.size === 1 ? values[0] : undefined;
}

/**
 * The sets of the given runs, newest set first. Within a set the documents are newest first; a scenario two documents
 * both hold is counted once, from the newer; the arrays of the documents (add times, instruments, sources) are joined,
 * and a part only one document has (profile, qualification, coverage) is the newest's that has it.
 */
export function benchSets(runs: readonly BenchRun[]): BenchSet[] {
  const groups = new Map<string, BenchRun[]>();
  for (const r of runs) {
    const k = setKey(r);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const sets: BenchSet[] = [];
  for (const docs of groups.values()) {
    docs.sort((a, b) => compareRunIds(b.id, a.id));
    const newest = docs[0]!;
    const seen = new Set<string>();
    const scenarios: BenchScenario[] = [];
    for (const d of docs) for (const s of d.scenarios) { const k = scenarioKey(s); if (!seen.has(k)) { seen.add(k); scenarios.push({ ...s, source: d.id }); } }
    const jacks: SetJack[] = [];
    for (const d of docs) {
      if (!d.jack) continue;
      const rates = [...new Set(d.scenarios.map((s) => s.rate))];
      const same = jacks.find((j) => JSON.stringify(j.jack) === JSON.stringify(d.jack));
      if (same) jacks.splice(jacks.indexOf(same), 1, { jack: same.jack, rates: [...new Set([...same.rates, ...rates])].sort((a, b) => a - b) });
      else jacks.push({ jack: d.jack, rates: rates.sort((a, b) => a - b) });
    }
    jacks.sort((a, b) => (a.rates[0] ?? 0) - (b.rates[0] ?? 0));
    const first = <K extends keyof BenchRun>(k: K): BenchRun[K] => docs.find((d) => d[k] !== undefined)?.[k] as BenchRun[K];
    const cold = docs.flatMap((d) => d.add_times?.cold ?? []);
    const warm = docs.flatMap((d) => d.add_times?.warm ?? []);
    const instruments = docs.flatMap((d) => d.instruments ?? []);
    const sources = docs.flatMap((d) => d.sources ?? []);
    sets.push({
      ...newest,
      ids: docs.map((d) => d.id),
      jacks,
      scenarios,
      window_s: agreed(docs.map((d) => d.window_s)),
      warmup_s: agreed(docs.map((d) => d.warmup_s)),
      composed_from: docs.length > 1 ? undefined : newest.composed_from,
      add_times: cold.length || warm.length ? { ...(cold.length ? { cold } : {}), ...(warm.length ? { warm } : {}) } : undefined,
      instruments: instruments.length ? instruments : undefined,
      sources: sources.length ? sources : undefined,
      profile: first('profile'),
      qualification: first('qualification'),
      coverage: first('coverage'),
    });
  }
  return sets.sort((a, b) => compareRunIds(b.id, a.id));
}

/** The set each machine class shows: latestPerClass over the sets (the newest current set, else the newest legacy one). */
export function latestSetPerClass(runs: readonly BenchRun[]): Map<MachineClass, BenchSet> {
  return latestPerClass(benchSets(runs));
}

/** The JACK server a rate of a set (or a single run) ran on, or undefined when the run recorded none. */
export function jackOf(run: BenchRun | BenchSet, rate: number): BenchRun['jack'] {
  const jacks = (run as BenchSet).jacks;
  if (!jacks) return run.jack;
  return jacks.find((j) => j.rates.includes(rate))?.jack ?? run.jack;
}

export type LegacyReason = 'noChannel' | 'notPackaged' | 'fewRepeats' | 'mixedRepeats' | 'noGate' | 'noModel';

/**
 * What a legacy run lacks against the current harness, read from the run (the same rules scripts/check-benchmarks.mjs
 * holds a current run to): the banner over it says these, never a fixed sentence. Each reason with the words it needs.
 */
export function legacyReasons(run: BenchRun): [LegacyReason, Record<string, string>][] {
  const out: [LegacyReason, Record<string, string>][] = [];
  const ok = run.scenarios.filter((s) => s.status === 'ok');
  if (!run.channel) out.push(['noChannel', {}]);
  const byHand = Object.entries(run.software).filter(([, v]) => String(v ?? '').includes('not packaged')).map(([k]) => k);
  if (byHand.length) out.push(['notPackaged', { names: byHand.join(', ') }]);
  if (ok.some((s) => (s.repeats ?? 1) < 3)) out.push(['fewRepeats', {}]);
  if (new Set(ok.map((s) => s.repeats ?? 1)).size > 1 && !run.composed_from) out.push(['mixedRepeats', {}]);
  if (ok.some((s) => !s.gate)) out.push(['noGate', {}]);
  if (/Default string|To be filled/i.test(run.machine.model)) out.push(['noModel', {}]);
  return out;
}

/** The repeat count of a run as the method line says it: one number, or the lowest and highest when they differ. */
export function repeatsOf(run: BenchRun): { readonly low: number; readonly high: number } {
  const r = run.scenarios.filter((s) => s.status === 'ok').map((s) => s.repeats ?? 1);
  return r.length ? { low: Math.min(...r), high: Math.max(...r) } : { low: 0, high: 0 };
}

/** A measured number as written, never rounded: 24 stays 24, 12.4 stays 12.4. */
export function show(n: number | null | undefined): string {
  return n === null || n === undefined ? '—' : String(n);
}

export interface Family {
  readonly id: string;
  readonly title: string;
}

/** The scenario families of a run in the order they first appear. */
export function families(run: BenchRun): Family[] {
  const out = new Map<string, Family>();
  for (const s of run.scenarios) if (!out.has(s.id)) out.set(s.id, { id: s.id, title: s.title });
  return [...out.values()];
}

/** A column of the comparison: a host in one mode. */
export interface Variant {
  readonly host: HostId;
  readonly mode: Mode | '';
}

export const variantKey = (v: { readonly host: HostId; readonly mode?: Mode | '' }): string => `${v.host}|${v.mode ?? ''}`;

const VARIANT_ORDER: readonly string[] = [
  'H2|auto', 'H2|chain-add', 'H2|chain', 'H2|plan', 'H2|pool', 'H2|pool-add', 'H2|individual', 'H2|',
  'H0|', 'H1|shared-process', 'H1|', 'H3|shared-process', 'H3|', 'H4|', 'H4|individual', 'H5|',
];

/** The columns of a family: every host and mode a row of it was measured in (or failed in), in a fixed order. */
export function variants(run: BenchRun, id: string): Variant[] {
  const seen = new Map<string, Variant>();
  for (const s of run.scenarios) if (s.id === id) seen.set(variantKey(s), { host: s.host, mode: s.mode ?? '' });
  const rank = (k: string) => { const i = VARIANT_ORDER.indexOf(k); return i < 0 ? VARIANT_ORDER.length : i; };
  return [...seen.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])).map(([, v]) => v);
}

export interface CompareRow {
  readonly rate: number;
  readonly frames: number;
  readonly stress: string;
  readonly cells: Readonly<Record<string, BenchScenario>>;
}

/** One row per rate, frames and stress of a family, one cell per host and mode. No row is dropped for its status. */
export function compareRows(run: BenchRun, id: string): CompareRow[] {
  const rows = new Map<string, { rate: number; frames: number; stress: string; cells: Record<string, BenchScenario> }>();
  for (const s of run.scenarios) {
    if (s.id !== id) continue;
    const stress = s.stress ?? 'none';
    const key = `${s.rate}|${s.frames}|${stress}`;
    const row = rows.get(key) ?? { rate: s.rate, frames: s.frames, stress, cells: {} };
    row.cells[variantKey(s)] ??= s;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => a.rate - b.rate || a.frames - b.frames || a.stress.localeCompare(b.stress));
}

/** The largest load of a family's rows, the length of a full bar: the highest repeat when measured, else the median. */
export function barScale(rows: readonly CompareRow[]): number {
  let top = 0;
  for (const r of rows) {
    for (const s of Object.values(r.cells)) {
      const v = s.status === 'ok' && s.gate?.verdict !== 'unstable' ? (s.spread?.dsp_load_avg?.[1] ?? s.dsp_load_max ?? s.dsp_load_avg ?? 0) : 0;
      if (v > top) top = v;
    }
  }
  return top;
}

/** A bar's width as a percentage of the family's scale; 0 when there is nothing to scale. */
export function barPercent(value: number | null | undefined, scale: number): number {
  return value && scale > 0 ? (value / scale) * 100 : 0;
}

/** "lowest to highest" of a measure over the repeats, as measured; null when the row has no spread for it. */
export function spreadOf(s: BenchScenario | Instrument, key: string): readonly [number, number] | null {
  return s.spread?.[key] ?? null;
}

export type Failure = 'failed' | 'xruns' | 'unstable';

export interface Acceptance {
  readonly pass: boolean;
  readonly reasons: readonly Failure[];
}

/**
 * The acceptance a row must meet: it ran (a host that was asked and did not is a failure, a host
 * that cannot run the scenario is declared unsupported and is not), not one repeat had an xrun,
 * and the soundness gate did not call it unstable (an unstable row is no figure: its repeats,
 * its twin or its machine state disagree). The median alone would hide a repeat with 21 xruns
 * behind a 0, so the highest repeat decides.
 */
export function acceptance(s: Pick<BenchScenario, 'status' | 'xruns' | 'spread'> & { readonly gate?: BenchScenario['gate'] }): Acceptance {
  const reasons: Failure[] = [];
  if (s.status === 'failed') reasons.push('failed');
  if (s.status === 'ok' && s.gate?.verdict === 'unstable') reasons.push('unstable');
  const worst = Math.max(s.xruns ?? 0, s.spread?.xruns?.[1] ?? 0);
  if (s.status === 'ok' && worst > 0) reasons.push('xruns');
  return { pass: reasons.length === 0, reasons };
}

export interface FailingRow {
  readonly runId: string;
  readonly scenario: BenchScenario;
  readonly reasons: readonly Failure[];
}

/**
 * Every row of the given runs that fails the acceptance, in run and row order, each named by the document it came
 * from (a set's row names its source document, not the set). Nothing is filtered by version or host.
 */
export function failingRows(runs: readonly BenchRun[]): FailingRow[] {
  const out: FailingRow[] = [];
  for (const run of runs) {
    for (const scenario of run.scenarios) {
      const a = acceptance(scenario);
      if (!a.pass) out.push({ runId: scenario.source ?? run.id, scenario, reasons: a.reasons });
    }
  }
  return out;
}

/** Rows measured under a stress other than none. */
export function stressRows(run: BenchRun): BenchScenario[] {
  return run.scenarios.filter((s) => s.stress !== undefined && s.stress !== 'none');
}

/** The runs of the same machine class and the same day as `run`, `run` first, the others by sequence, newest first. */
export function sameDayRuns(runs: readonly BenchRun[], run: BenchRun): BenchRun[] {
  const day = run.id.split('-')[1];
  const others = runs.filter((r) => r.id !== run.id && r.machine.class === run.machine.class && r.id.split('-')[1] === day);
  return [run, ...others.sort((a, b) => compareRunIds(b.id, a.id))];
}

/** A host as the headline table names it: the host, and for plugin-hostd the mode it ran in. */
export interface LowestHost {
  readonly key: string;
  readonly host: HostId;
  readonly mode?: Mode;
}

/**
 * The hosts of the headline table, in order. plugin-hostd's lines are its default (auto), the path Zynthian's engine
 * uses (chain-add) and the shared pool; one worker per plugin, the heavy mode, stays in the family tables. The
 * console's native strips (H0) and a Zynthian native engine (H5) are lines only in the families that measured them.
 */
export const LOWEST_HOSTS: readonly LowestHost[] = [
  { key: 'H0', host: 'H0' },
  { key: 'H1', host: 'H1' },
  { key: 'H2|auto', host: 'H2', mode: 'auto' },
  { key: 'H2|chain-add', host: 'H2', mode: 'chain-add' },
  { key: 'H2|pool', host: 'H2', mode: 'pool' },
  { key: 'H3', host: 'H3' },
  { key: 'H4', host: 'H4' },
  { key: 'H5', host: 'H5' },
];
/** Hosts whose line is left out of a family that did not measure them. */
const ONLY_WHERE_MEASURED: ReadonlySet<HostId> = new Set(['H0', 'H5']);

export type LowestCell =
  | { readonly kind: 'clean'; readonly frames: number; readonly ms: number; readonly vsModHost: number | null; readonly vsJalv: number | null }
  | { readonly kind: 'none'; readonly smallest: number; readonly ms: number }
  | { readonly kind: 'unsupported' | 'failed'; readonly note: string }
  | { readonly kind: 'absent' };

export interface LowestLine {
  readonly host: LowestHost;
  readonly cell: LowestCell;
}

export interface LowestGroup {
  readonly family: string;
  readonly title: string;
  readonly rate: number;
  readonly lines: readonly LowestLine[];
}

/** Milliseconds of a buffer: frames over the rate. */
export const bufferMs = (frames: number, rate: number): number => (frames / rate) * 1000;

/** A row is clean when it ran and no repeat had an xrun (the highest repeat decides, as in the acceptance). */
const isClean = (s: BenchScenario): boolean => s.status === 'ok' && acceptance(s).pass;

function lowestCell(rows: readonly BenchScenario[], rate: number): Exclude<LowestCell, { kind: 'clean' }> | { kind: 'clean'; frames: number; ms: number } {
  if (rows.length === 0) return { kind: 'absent' };
  const clean = rows.filter(isClean).map((s) => s.frames);
  if (clean.length) {
    const frames = Math.min(...clean);
    return { kind: 'clean', frames, ms: bufferMs(frames, rate) };
  }
  const ran = rows.filter((s) => s.status === 'ok').map((s) => s.frames);
  if (ran.length) {
    const smallest = Math.min(...ran);
    return { kind: 'none', smallest, ms: bufferMs(smallest, rate) };
  }
  const failed = rows.find((s) => s.status === 'failed');
  if (failed) return { kind: 'failed', note: failed.note ?? '' };
  return { kind: 'unsupported', note: rows[0]!.note ?? '' };
}

/**
 * The headline: per scenario family and rate, per host, the smallest frames at which every repeat
 * had no xrun, with its milliseconds and its ratio to mod-host and to jalv. Read from the rows of
 * the run (stress none), nothing else.
 */
export function lowestBuffers(run: BenchRun): LowestGroup[] {
  const groups: LowestGroup[] = [];
  for (const f of families(run)) {
    const rows = run.scenarios.filter((s) => s.id === f.id && (s.stress ?? 'none') === 'none');
    const rates = [...new Set(rows.map((s) => s.rate))].sort((a, b) => a - b);
    for (const rate of rates) {
      const base = LOWEST_HOSTS.map((h) => ({
        host: h,
        cell: lowestCell(rows.filter((s) => s.rate === rate && s.host === h.host && (h.mode === undefined || h.host !== 'H2' || s.mode === h.mode)), rate),
      }));
      const framesOf = (key: string) => {
        const c = base.find((b) => b.host.key === key)?.cell;
        return c?.kind === 'clean' ? c.frames : null;
      };
      const mod = framesOf('H3');
      const jalv = framesOf('H4');
      const lines = base.filter(({ host, cell }) => !(cell.kind === 'absent' && ONLY_WHERE_MEASURED.has(host.host))).map(({ host, cell }): LowestLine => cell.kind === 'clean'
        ? { host, cell: { ...cell, vsModHost: mod === null ? null : mod / cell.frames, vsJalv: jalv === null ? null : jalv / cell.frames } }
        : { host, cell });
      if (lines.every((l) => l.cell.kind === 'absent')) continue;
      groups.push({ family: f.id, title: f.title, rate, lines });
    }
  }
  return groups;
}

/** One line of the strips section: N strips at one rate and frames, the console's native walk against plugin-hostd. */
export interface StripLine {
  readonly instances: number;
  readonly rate: number;
  readonly frames: number;
  readonly native: BenchScenario | null;
  readonly hosted: readonly BenchScenario[];
}

/** N of a strips row: its `instances`, else the number in its id (strip16, strip96). */
const instancesOf = (s: BenchScenario): number | null => s.instances ?? (/^strip(\d+)$/.exec(s.id) ? Number(/^strip(\d+)$/.exec(s.id)![1]) : null);

/** The strips family: per N, rate and frames, the H0 row and every plugin-hostd placement (stress none), in mode order. */
export function stripLines(run: BenchRun): StripLine[] {
  const lines = new Map<string, { instances: number; rate: number; frames: number; native: BenchScenario | null; hosted: BenchScenario[] }>();
  for (const s of run.scenarios) {
    const n = /^strip\d+$/.test(s.id) ? instancesOf(s) : null;
    if (n === null || (s.stress ?? 'none') !== 'none' || (s.host !== 'H0' && s.host !== 'H2')) continue;
    const key = `${n}|${s.rate}|${s.frames}`;
    const line = lines.get(key) ?? { instances: n, rate: s.rate, frames: s.frames, native: null, hosted: [] };
    if (s.host === 'H0') line.native ??= s;
    else line.hosted.push(s);
    lines.set(key, line);
  }
  const rank = (s: BenchScenario) => { const i = VARIANT_ORDER.indexOf(variantKey(s)); return i < 0 ? VARIANT_ORDER.length : i; };
  return [...lines.values()]
    .map((l) => ({ ...l, hosted: [...l.hosted].sort((a, b) => rank(a) - rank(b)) }))
    .sort((a, b) => a.instances - b.instances || a.rate - b.rate || a.frames - b.frames);
}

/** PSS per worker of a plugin-hostd row: its workers' PSS over its worker processes (every process but the daemon). */
export function pssPerWorker(s: BenchScenario): number | null {
  const workers = s.pss_split?.workers;
  if (workers == null || s.processes == null || s.processes < 2) return null;
  return Math.round((workers / (s.processes - 1)) * 10) / 10;
}

/** A cell of the before/after table: the same H2 cell measured before the change and in the published run. */
export interface BeforeAfterLine {
  readonly id: string;
  readonly mode: 'chain' | 'pool';
  readonly rate: number;
  readonly frames: number;
  readonly before: BenchScenario | null;
  readonly after: BenchScenario | null;
}

/**
 * plugin-hostd#377 before and after: every H2 chain and pool cell (stress none) of the published run and of the
 * before document of the same machine class, paired by scenario, mode, rate and frames. A cell measured on one side
 * only is kept, with null on the other.
 */
export function beforeAfter(run: BenchRun, before: BenchRun): BeforeAfterLine[] {
  const lines = new Map<string, { id: string; mode: 'chain' | 'pool'; rate: number; frames: number; before: BenchScenario | null; after: BenchScenario | null }>();
  const take = (r: BenchRun, side: 'before' | 'after') => {
    for (const s of r.scenarios) {
      if (s.host !== 'H2' || (s.mode !== 'chain' && s.mode !== 'pool') || (s.stress ?? 'none') !== 'none') continue;
      const key = `${s.id}|${s.mode}|${s.rate}|${s.frames}`;
      const line = lines.get(key) ?? { id: s.id, mode: s.mode, rate: s.rate, frames: s.frames, before: null, after: null };
      line[side] ??= s;
      lines.set(key, line);
    }
  };
  if (before.machine.class !== run.machine.class) return [];
  take(before, 'before');
  take(run, 'after');
  return [...lines.values()].sort((a, b) => a.id.localeCompare(b.id) || a.mode.localeCompare(b.mode) || a.rate - b.rate || a.frames - b.frames);
}
