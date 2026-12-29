# Benchmark data

What the bench harness of `plugin-hostd` measured: one JSON document per run, format `omx-bench/1`.
The website's `/benchmarks` page is generated from the newest SET of each machine class in `runs/`: the current
harness writes one document per rate and scenario group (fx, zy and pool at 48, 96 and 192 kHz), and every document of
one machine class, channel, machine and package set (the `software` map, whole) is read as one set, newest first
(`app/utils/benchmarkModel.ts`, `benchSets`). The page's footer lists the documents of the set; a rate that ran on
another JACK driver than the rest is said so in the method line, from each document's `jack`.

- `schema/omx-bench.v1.schema.json`: the contract (JSON Schema 2020-12), the harness's own file
  (plugin-hostd `bench/schema/omx-bench.v1.schema.json`) copied byte for byte. `schema/SOURCE.json` names the
  plugin-hostd commit it was copied from and its sha256; the check refuses a schema whose bytes are not that sha256.
  One schema: nothing of a harness document (`gate`, `repeat_state`, `output`, `process_set`, the cycle and xrun
  counters) is stripped to make it pass.
- `runs/<run id>.json`: one run each. The file name is the run id, `<class>-<yyyymmdd>-<seq>`, and the
  class is `rpi5`, `desk` or `ci`.
- `before-377/<run id>.json`: the plugin-hostd#377 before run of a machine class (chain and pool cells measured on the
  channel just before the change), held to every rule of a run; the page pairs it with the published run.
- `legacy-runs.json`: the runs measured with the superseded harness, named one by one, dated on or before its cutoff.
  They validate against `schema/omx-bench.v1.legacy.schema.json` and the page shows them under a banner that says so.

A published document is ONE harness run, copied as the harness wrote it. A document composed of several runs names
them in `composed_from`, and that is the only way one document may hold rows of different repeat counts.

`npm run benchmarks:check` validates every run against the schema and refuses a file name that is not
the run id, a class the id and the machine disagree on, a scenario measured twice, a maximum below its
average, and a chain or shared process on a host that does not run one. A run of the current harness is also
refused when an ok row has fewer than 3 repeats, when its rows mix repeat counts with no `composed_from`, when
`machine.model` is a firmware placeholder ("Default string", "To be filled by O.E.M."), when a package is
"not packaged", when it names no `channel`, when an ok row carries no gate verdict or an unstable verdict names no
reason, and when more than 10 % of its rows are `unsupported`. The check lists the legacy runs by name on every run,
refuses a legacy entry dated after the cutoff or with no file, and refuses a legacy entry that meets every current
rule. It then checks that `content/features/pi-bench.yml` is what `scripts/feature-from-run.mjs` generates from the
newest Pi 5 run (`npm run benchmarks:feature` writes it). The website build runs it first.

## The hosts

| Id | Host |
| --- | --- |
| H1 | omx-clap-host alone, driven through the mod-host protocol on its own port |
| H2 | plugin-hostd with omx-clap-host as its worker |
| H3 | mod-host (LV2 only) |
| H4 | jalv, one process per plugin |
| H0 | the console's native strips (the `strips` family only) |
| H5 | a Zynthian native engine, started as Zynthian starts it |

## Scenarios

A scenario is one host running one set of plugins at one rate and frames. `id` names the family the page
shows as one table (`idle`, `clap1`, `lv2-1`, `chain3`, `clap16`, `pianoteq`), `title` is its text.
A host that cannot run a scenario has `status: "unsupported"` and the reason in `note`; a host that dies has
`status: "failed"` and the reason in `note` (`host process lost` when it was killed). A number is a measured
value or absent. `dsp_load_avg` and `dsp_load_max` are percent of the audio cycle. `recover_ms` is the time
from `kill -9` of the process that holds one plugin until audio runs again, and only H2 has one.

## Repeats, xruns and acceptance

A scenario measured over several repeats records `repeats`, the median of each measure beside it, and
`spread`: per measure, `[lowest, highest]` over the repeats. `xruns` is the median number of xruns of a
repeat and `spread.xruns` the lowest and highest repeat. The check refuses a repeated row that records no
xruns, a figure outside its own spread and a spread that runs backwards.

The acceptance of a row is that it ran and that no repeat had an xrun. The page decides it from the highest
repeat, never from the median alone, marks a row that fails, and lists every such row of the day's runs.
A row is never dropped for failing: `status: "failed"` keeps the reason in `note`.

`nice` is the nice value the run started its programs at, absent when it is not on record. It reaches the threads that
are not real-time, so `add_ms` is not compared between a row that has it and one that does not.

`stress` names the load applied while measuring (`none` for an idle graph). A run with no stress rows says
so on the page.

## Scenarios of the Pi 5 matrix

`cvp24` is 24 plugins with CLAP builds (Calf as LV2), `cvp24-lv2` the same 24 as LV2 builds, `tp10` ten
third-party LV2 effects; `cvp8` and `cvp16` the first 8 and 16 of the 24, `cvc3`, `cvc8` and `cvc16` omx comp, delay
and drive in turn (CLAP builds), `pianoteq` one Pianoteq 9 instance playing five-note chords, `idle` the host with no
plugin. `mode` names how a host ran them:

| Mode | Host | What runs |
| --- | --- | --- |
| `chain-add` | H2 | plugins added one by one into one chain, one worker |
| `chain` | H2 | the chain built after the adds |
| `individual` | H2 | no chain, each instance in its own worker |
| `shared-process` | H1, H3 | every instance inside the one process |
| `plan` | H2 | the daemon's planner groups the members; one worker per segment |
| `pool` | H2 | the same plan, and the members it left alone that may share run in one pool worker |
| `pool-add` | H2 | every plugin added into one pool worker |
| `auto` | H2 | the daemon's default: `add ... place=auto`, its `placed` reply kept in `placement_reply` |
| `individual` | H4 | one jalv process per plugin |

Per row: `processes`, `rss_mb_total`, `pss_mb_total` (sums over the host's processes of `VmRSS` and of the
`Pss` field of `/proc/<pid>/smaps_rollup`), `cpu_pct`, `ctx_switches`, `jack_clients`, `latency_frames`,
`add_ms` and the DSP load. A row can carry `software` for a version that differs from the run's: the
`rpi5-20261102-2` run has omx-clap-host rows on omx-clap-core 0.26.3 and plugin-hostd rows on 0.26.4.

## Other sections of a run

`add_times` (cold and warm, each with median, lowest and highest), `instruments` (DSP load, PSS, xruns and
peak per note count), `qualification` (the device's counts), `profile` (shares of the worker's audio thread)
and `sources` (the records the figures were read from).

## Adding a run

Run the bench harness on the machine, copy the document it writes to `benchmarks/runs/<run id>.json`
without editing a figure, run `npm run benchmarks:check`, and open a pull request. A run replaces the one
shown for its class when its day is later, or its sequence higher on the same day. The page also lists the
rows that did not pass in the other runs of that day.

`rpi5-20261102-1.json` is the document the harness wrote for every host on omx-clap-core 0.26.3. `rpi5-20261102-2.json`
is composed from the device runs of the same day: its H1 and H3 rows are the first run's, its H2 rows the same bench
rerun on 0.26.4, each row unedited. `rpi5-20261105-1.json` is composed from the device runs on the audio interface of that day, at plugin-hostd 0.18.0
and omx-clap-host 0.29.0: every row at real-time priority 70 with 3 periods per buffer (Zynthian's own setting), at 48 and
96 kHz, each row unedited; where a row was run again alone because the shared run's spread was too wide, the row run alone
is the one kept (Pianoteq on plugin-hostd and jalv at 48 kHz and 256 frames, the 16-plugin CLAP set on omx-clap-host and
plugin-hostd at 48 kHz and 128 frames). Its `jack` field names the server's driver, device, priority and periods. The method and every table are in the technical note
[plugin-hostd on a Raspberry Pi 5](https://openmixer.org/notes/plugin-hostd-on-a-raspberry-pi-5).

`desk-20261106-1.json` is composed from the desk runs of the same build: its 64-frame rows are the run at 48000,
96000 and 192000 Hz, its 128- and 256-frame rows the run at 96000 Hz, and a row in which JACK did not answer is the
same row measured again alone, unedited. A row of the 128- and 256-frame run says `nice: 19`; the 64-frame rows ran at
a nice value that is not on record. `software` names the Fedora package `lv2-calf-plugins`, the Debian one
`calf-plugins`.

`rpi5-20261202-2.json` and `rpi5-20261202-1.json` are the Raspberry Pi 5 runs of 2 December on the staging channel
(plugin-hostd 0.23.4, omx-clap-host 0.37.0), Zynthian and its JACK server stopped for the run, governor `performance`,
no stress. `-2`, the one the page shows, is 48000 Hz and 256 frames on the audio interface (`hw:M2`, 3 periods), every
row 3 repeats of 45 s. `-1` holds 96000 Hz at 512 frames and 192000 Hz at 1024 frames on the dummy JACK driver (the
interface was not driven at those rates), every row one window of 30 s. Each document is composed of two harness runs of
the same night with the same `machine`, `software` and `jack`, each row unedited: `idle`, `cvp16`, `cvc16` and `pianoteq`
from the first, `surge`, `pedal7` and `tp10` from a second one, because in the first the unit had no `HOME` (Surge XT
did not load) and did not search Zynthian's plugin folders (`pedal7` and `tp10` read `unsupported`). `surge` on H2 is
`failed` at the three rates (a host process exited during the window); on H1 it is measured. `surge` on H3 and H4 and
`idle` on H4 are `unsupported`. `tp10` on H2 `chain` and `chain-add` at the three rates, and on H1 at 48000 Hz, carry the
gate verdict `unstable`: their output level differs from the same set run one process per plugin. `pianoteq` is the
Pianoteq demo LV2 and its rows count 1 to 4 xruns.

`desk-20261202-1.json` is composed from the desk runs of 1 and 2 December: one document per rate and frames, at 48000,
96000 and 192000 Hz and 128 and 256 frames (no 64-frame rows), six documents of 60 rows, each row unedited. Every row is
3 repeats of 10 s on the dummy JACK driver at priority 70, no stress, governor `performance`; the six documents agree on
`machine`, `software` and `jack`. The machine is not the desk of `desk-20261106-1` (here an Intel Pentium Gold 8505 with 6
cores, Fedora 45, packages of the openmixer staging channel; Surge XT 1.3.4 is the upstream build), so the two runs are not
compared row for row. `kill1` reads `failed` with `host process lost` on H1, H3 and H4, by design. The `unsupported` rows are
`pianoteq` (no Pianoteq bundle on this machine), `tp10` (four of its plugins are not packaged by Fedora), `pedal7` (the
guitar rack plugins cannot be had on Fedora), `surge` on H3 and H4 (Surge XT has no LV2 build), `idle` on H4 and `clap1` on
H3 and H4. Three rows failed for a reason of the run and are the same row measured again alone, same settings, in the
same container, unedited: `idle` on H2 at 48000 Hz and 256 frames and `lv2-1` on H1 at 96000 Hz and 256 frames (JACK did
not answer), and `surge` on H2 at 48000 Hz and 128 frames (a host process exited during the window). `software` names the
Fedora package `lv2-calf-plugins` and, new in the schema, `surge-xt`.

## Versioning

`schema` is the string `omx-bench/1`. Adding an optional field keeps the version; renaming or removing a
field or changing its meaning is a new version with its own schema file.

## Interim figures of the hardware tier

`/benchmarks/zynthian-interim` shows what the Raspberry Pi 5 with its RME interface measured before the matrix is
complete, labelled preliminary until the reference-tier matrix replaces it at the next release. Its data,
`app/data/zynthian-interim.json`, is written by `scripts/zynthian-interim.mjs` from the harness's runs as written, the
bench gate's report and the qualification grid's log; the runs themselves stay out of `runs/`, so the main page's
tables and host comparisons never read a partial matrix. Only plugin-hostd's own rows carry figures. The file names
each run and its sha256.

The page's last section is the matrix by period length: one table per periods value, a row per period length, a column
per rate (192 kHz among them), each cell with its frames, its xruns and per host the rows with no xrun over the rows
that ran, and each rate's safe minimum. Its data, `app/data/zynthian-interim-periods.json`, is written by
`scripts/zynthian-interim-periods.mjs` from plugin-hostd's `bench/matrix.sh --json` reading and the runs it read. The
counts are each host's own rows and rank no host against another.
