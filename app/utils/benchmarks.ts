// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * The benchmark runs the /benchmarks page renders: every file of benchmarks/runs/, read at build
 * time, each marked `legacy` when benchmarks/legacy-runs.json names it (measured with the
 * superseded harness), and the before documents of benchmarks/before-377/. `npm run benchmarks:check`
 * has validated each before this module is bundled. The functions that derive the tables are in
 * benchmarkModel.ts.
 */

import legacyList from '../../benchmarks/legacy-runs.json';

const files = import.meta.glob<BenchRun>('../../benchmarks/runs/*.json', { eager: true, import: 'default' });
const beforeFiles = import.meta.glob<BenchRun>('../../benchmarks/before-377/*.json', { eager: true, import: 'default' });
const legacyIds = new Set<string>((legacyList as { runs: string[] }).runs);

/** Every run, as committed, marked legacy when the list names it. */
export function benchRuns(): BenchRun[] {
  return Object.values(files).map((r) => (legacyIds.has(r.id) ? { ...r, legacy: true } : r));
}

/** The run of each machine class the site shows (benchmarkModel.latestPerClass). */
export function benchLatest(): Map<MachineClass, BenchRun> {
  return latestPerClass(benchRuns());
}

/** The newest plugin-hostd#377 before document of a machine class, or null. */
export function benchBefore(klass: MachineClass): BenchRun | null {
  return latestPerClass(Object.values(beforeFiles)).get(klass) ?? null;
}
