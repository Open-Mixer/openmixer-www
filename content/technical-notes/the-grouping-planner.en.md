---
title: "The grouping planner: hostd schedules the plugin graph like an operating system"
summary: The planner places each plugin where it runs best, watches what happens, and moves it when the show changes. A channel is a rack and a rack is a chain; chains pack into workers under hard limits and soft preferences; re-planning follows events, never a timer; a running plugin moves make-before-break with a crossfade. Both audio servers, JACK2 and PipeWire, run the same design with their own cost models.
measured: The design of plugin-hostd's grouping, October 2026, reworked on 8 December 2026 after the Raspberry Pi 5 instrument rows (fluidsynth 11.8 % chained against 2.4 % pooled, Pianoteq 75.6 against 29.2). Status - ruled by the owner on 8 December 2026, to be built in slices; the safety and performance split was ruled on 30 November 2026 (siblings, then packing and observing, then migration, then the show's vocabulary, then the deadline); the new words are marked, each a name for the owner to rule. Grouping is off by default until the benchmark publishes a win on a Raspberry Pi 5 and on a desktop.
topic: host
order: 50
---

## The problem

plugin-hostd can run many plugins in one process, which saves CPU and memory. A chain is all-or-nothing, though: a
controller declares the members of a strip as one chain, and one member that may not share a process (no qualification
verdict, or a verdict of `isolated`) makes the whole strip run one process per plugin. Nothing is learned from what a plugin
did on the machine either.

The first planner had a second flaw, found on the grouped benchmark. Its input was "members in signal order" and its one
rule of load a scalar sum against `group_cost_max`. Both assume every member takes the previous one's output. For a strip's
inserts that is true by construction. For members that run side by side (instruments on channels, a layer, a parallel
branch) it is false, and the daemon then did the one thing a scheduler must never do: it serialised work the runtime would
have run in parallel. A chain is ONE JACK client and one thread, so its period cost is the SUM of its members; a pool is one
client per member, so JACK2 wakes them together and the period cost is the MAX. Measured on a Raspberry Pi 5 (8
instruments, 256 frames): fluidsynth 11.8 % chained against 2.4 % pooled, Pianoteq 75.6 against 29.2, setBfree 18.7 against
4.4, Surge 32.3 against 5.2, ZynAddSubFX 17.6 against 1.8. Under `auto` the 60 % cap then spilled ZynAddSubFX's 6th to 8th
members into three processes (256 MB) without ever answering `pool`: `auto` knew two words, `own` and `chain`.

**The model.** A planner is a scheduler, like an operating system's, and decides the same kind of things: it places a task
quickly when it arrives, watches how it behaves, and moves it when a better place exists. hostd analyses the graph and makes
the changes and plans from its configuration, unless a person has set a placement by hand. Each audio period
is a deadline. The plugin graph is a synchronous-dataflow DAG: one block per port per period, fixed rates, so a static
schedule exists and every edge holds exactly one block. Each node has a measured cost on this host class (the qualification
record's `coreFractionP95` at a rate and quantum, the history's `cpu_p95_solo`). The machine is P audio cores (the daemon
already counts them; 3 on a Pi 5). Pins are affinity and isolation constraints: `isolated` is a node that may share no
process. **JACK2 is the dispatcher**: every period its graph manager wakes each client whose inputs are done, in parallel
across the cores the kernel offers, in the order of the links. plugin-hostd does not re-implement that. It decides the
PARTITION only: which nodes share a client (a thread, whose members run in series in memory) and which clients share a
process (a worker: one failure domain, one load of each binary). Cutting a JACK edge costs one hop, about 5 microseconds of
cold wake-up and one thread; clustering a parallel edge costs the whole clustered node's time on the critical path. Latency
does not grow per hop inside one JACK graph (one period end to end, whatever the cut); hops sum only when a placement spans
hosts (AVB/TSN time-aware scheduling), which is out of scope here and noted so nobody reads a cut as added latency.

The planner answers a different question from a chain. A chain is the controller's statement: these run together, in this
order. A plan is the daemon's answer to: given these, in this order, which of them may run together. It ends in the `chain`
and `add` calls the daemon already has; it adds no new way to run a plugin.

## The planner

A pure function in plugin-hostd: the same inputs give the same plan, byte for byte, and it reads no clock and no file while
it decides.

**Inputs**: the members in signal order (instance, uri, format); for each, its pin (files, layout, verdict or none), its
cost (`coreFractionP95` at the running rate and quantum) and latency from the qualification record when there is one, its
history on this host class, and its edge: whether it takes the previous member's output or is a source or a *sibling* that
takes no rack member's output. The settings are `require_pins`, `pin_mode` and the host's chain capacity; the load rule
reads the audio core count and the deadline (below) in place of `group_cost_max`.

**Where the edge comes from, never from a literal in the daemon, and never from a setting.** An edge is read from
execution, not configured (the owner's rule: derive from execution and measurement before adding
configuration). In two steps, one per slice:

1. At `add`, the scan descriptor is the provisional guess. A member whose features hold `instrument`, or whose ports hold no
   audio input of the `main` role, is a source and takes nothing from the previous member. The words are the descriptor
   domain's own, read from the descriptors store, never matched against a string typed in the daemon. This needs no grammar
   change: the five instrument rows of the benchmark and the Zynthian sets are sources.
2. Once the plugins run, the daemon reads the live JACK graph: the connections between clients and the graph-order
   callback. It decides again when links change. Which plugin feeds which is what the links say, so `add` carries no word to name it: a
   setting a person would have to keep true, where the running graph already knows. Moving a running plugin has a cost, as migrating a task does in an OS, so the daemon migrates only
   at a safe moment (the member is idle or being restored, never mid-callback) or when the gain is large.

A member whose request is a person's `chain` keeps it: a mode a person names wins a performance conflict (the owner's safety and performance ruling), and a layer (instruments after a chain head, the head's MIDI, outputs summed) is exactly a chain of siblings
a person asked for. `auto` never makes one.

**Output**: a list of segments in signal order. A segment is a maximal run of consecutive members joined by edges that the
rules below let share, or one member alone. A segment of two or more is declared as a chain in one worker. A segment of one
whose only reason is `sibling` (*name for the owner*) or no neighbour, and whose pin lets it share, goes to the rack's pool,
`pool:rack<rack>`: one JACK client per member in ONE worker, so JACK2 runs them side by side and the binary loads once (pooled
fluidsynth x8 measured 271 MB against 1347 MB `own`). A segment of one for a safety reason (`verdict-isolated`,
`no-verdict`, `format-world`, `refused`) runs `own`, as before. Every member left alone gets one reason code.

Segments are runs of consecutive members because a chain is one callback in the declared order, and a member left out of
the middle must keep its place in the signal path. So `A B C D E` with `C` unfit becomes `[A B] [C] [D E]`.

This is linear clustering (Sarkar) restricted to single-in, single-out edges: equivalently a min-cut where every JACK hop
is an edge of weight one hop and every parallel edge has the weight of the clustered node's cost on the critical path, so
the cut always falls on parallel edges and never inside a serial path. The general forms (DSC's zeroing of the heaviest
edge, Kernighan-Lin, multilevel partitioning for sends and side-chains) are not needed while a rack is a list with sources
in it; they are named so nobody re-derives the family.

```figure
segments
```

**Rules, in this order; the first that matches a member decides it.**

| reason | when | the member |
|---|---|---|
| `refused` | pin verdict `refused` | is not added at all (-516) |
| `no-pin` | no pin, `pin_mode strict` | is not added (-508) |
| `no-verdict` | a pin without a verdict (a learned pin) | runs alone |
| `verdict-isolated` | verdict `isolated` | runs alone |
| `format-world` | its format pins only in a world of its own, and the chain's union world cannot be built | runs alone |
| `history-crashed` | the history marks it crashed | runs alone |
| `history-xruns` | the history marks it as raising xruns when grouped | runs alone |
| `cost-over` | its cost alone is over `group_cost_max` (retired by the deadline slice) | runs alone |
| `sibling` | its edge is "takes no rack member's output": a source, or a member the live graph shows unlinked from the previous one (*name for the owner*) | never joins the open segment; starts one of its own, placed `pool:rack<rack>` under `auto` |
| `format-mixed` | its program differs from the open segment's and the two do not both run chains in one client | starts a new segment |
| `group-full` | the open segment holds `group_max` members | starts a new segment |
| `group-cost` | its cost takes the open segment over `group_cost_max` (retired by the deadline slice) | starts a new segment |
| `deadline-over` | admitting it takes the predicted makespan over the deadline (*name for the owner*; deadline slice) | refused under `auto`, placed and told under a person's mode |

Until the deadline slice lands `cost-over` and `group-cost` stand, but a `sibling` is never summed into a segment it is not in:
ZynAddSubFX's 8 members are 8 pooled clients, with no `cost-over` and no spill.

**Invariant, the property the tests hold.** Two members share a segment only if a path of serial edges joins them with no
member left out between. Two siblings, members with no path between them, are never in one segment, whatever their pins,
costs or classes. A plan made of serial members only is byte for byte the plan the first planner made.

A member no rule matches joins the open segment. A plugin with no history is judged by its pin and cost alone: no history
is neutral, or a plugin could never earn one. `group_cost_max` is a fraction of one core; a segment is one callback, so its
members' costs add. A member with no known cost counts as the median of the segment's known costs (zero when none is
known), and the reasons say `cost-assumed`.

A member left alone only because it was next to an unfit one may share a pool with such members of other chains. A pool
saves resident memory, not wake-ups: each member stays a JACK client. Two chains never share a chain worker.

```figure
pool
```

## The rack is a channel

A rack is one channel: one serial chain, one JACK client, one thread. An instrument channel is an instrument and then its
effects; an audio channel is an input and then its effects; an FX channel is an aux return, the sum of the sends that feed it
followed by its effects, so it runs after its feeders; a bus is a join. The same instrument may run on several channels, each
its own rack. Between racks the graph is parallel except at the joins, so the critical path is the slowest channel, then its FX
return, then the master. The audio server is the dispatcher; hostd never pins a core or orders a wake-up.

## Packing: hard limits, soft preferences

A worker is a process holding several clients. Which clients share one is bin-packing, and it never changes what a client
computes. The hard limits, in order:

1. **A manual placement is pinned.** An explicit `own`, `chain` or `pool:<name>` from a person, a controller's policy or a
   rack's `placement=` is never moved, and the planner packs around it. `auto` is the only word the planner may move.
2. An isolation pin (an `isolated` verdict, a quarantine) gets a worker of its own.
3. A named pool keeps to its own workers and cap.
4. One format per worker, the deadline per worker, and the free RAM at the moment of the add.
5. **The blast radius, derived per show.** A plugin with a crash or a quarantine on record for this host class and server gets
   a worker of its own. Every other chain packs up to a ceiling declared in the contract (recommended 8 chains per worker), so
   a crash re-racks one group of channels and never the show.

The soft preferences: chains with the same set of plugin types pack together, and chains that share a binary pack together,
weighted by what the type's measured proportional memory says it saves. The weight is large for sample-based instruments
(Pianoteq, fluidsynth, sfizz load one sample set) and near zero for small effects, whose code pages the system shares anyway:
an omx-strip on 128 channels is 128 clients in at least 16 workers, never one worker.

## Events, not timers

The planner reads what hostd already hears: adds and removes, xruns, worker deaths, the controller's link lines, and the audio
server's port-connect and graph-order callbacks. A measurement window closes on the supervision tick that already exists. The
planner is a pure function of those inputs and runs on events only: a link change, an add or remove, an xrun attributed to a
worker, a measured cost drifting from its prediction, a deadline or RAM breach, a crash or a quarantine, a type's cost becoming
known. It has no timer. Its answer is a diff against the running placement, and a pinned placement is never in it.

## Moving a running plugin: make before break

A move is applied only when its predicted gain passes a declared threshold, after a declared cooldown, one at a time, because
a move briefly runs a second copy of the plugin. The sequence:

1. Save the one instance's state just before the move.
2. Create the new instance in the target worker while the old one keeps running.
3. Restore its state and parameters and connect its inputs only: it runs warm beside the old one, its outputs unlinked.
4. **Crossfade in the host**: a real-time-safe gain ramp fades the old output out and the new one in while both are connected to
   the same destination, so the server's own summing is the crossfade. Then the old one is disconnected and removed.
5. A failure at any step leaves the old instance running. A plugin whose state cannot be saved is not moved
   (`no-move:state`, *name for the owner*) and stays.

The public instance number never changes. The sequence uses only connect, disconnect and the host's ramp, so it is the same on
both servers. A plugin that crashes while moving is quarantined to a worker of its own.

## The show's vocabulary

The planner learns which plugin types the show uses: the types of the live racks plus the history of this host class and server
with at least two windows. From that it derives four things. Exact costs per type at the running rate. Homogeneous workers
(chains with the same type set pack together). One pre-warmed spare worker per format and type set in use, with the vocabulary's
binaries loaded and nothing instantiated, so a usual add spawns and loads nothing; the spare counts against the free RAM and is
dropped first under pressure. And outliers: a chain holding a type outside the vocabulary, or with fewer than two windows, runs
alone (`measure-first`, *name for the owner*) until it is measured, then migrates in. Nothing is refused for being rare.

## Two servers, one design

The console runs its plugin workers on PipeWire, on the console's clock; Zynthian and the benchmarks run JACK2. The planner,
the packer, the chain, the crossfade, the migration sequence and the vocabulary name no server. The two differ in cost: the
history record and the qualification store's figures carry the server (name and version) beside the host class and the rate and
quantum, so a PipeWire show is never priced from JACK2 windows. What the design assumes of a server (separate clients run in
parallel; a link change takes effect at a quantum boundary; the connect callbacks fire promptly) is measured on each server
before the console relies on it. Where a server serialises clients, the model degrades to chains only there and says so. The
benchmark runs every row on both servers, with the server in the row; a row that exists on one server is marked, never
generalised.

## The deadline: will the period be met

A chain of serial members still sums on one thread, and eight pooled clients still share P cores, so the planner must say
whether the period will be met before JACK says it was not. The last slice adds a critical-path makespan, HEFT-like, as
PREDICTION only; JACK2 keeps the dispatch.

- Tasks are the clients the partition makes: a segment's length is the sum of its members' costs; a pooled or `own`
  member's length is its own cost. Costs are measured at the RUNNING rate and quantum, as the first live worker reports its
  JACK server's, not a rate and quantum typed into a setting.
- The critical path is the longest path of task lengths. The makespan cannot be less than max(critical path, total / P); the
  prediction is a list schedule by upward rank onto P cores (HEFT), cheap at 62 members.
- Admission: a member is admitted when the predicted makespan is at most `deadline_max` of the period (a figure of the
  makespan, *name for the owner*: `makespan_percent`). `deadline_max` is 60 % of the period on the live audio cores. It is
  a contract declaration, not a setting a person edits, and it replaces `group_cost_max`. Over it, `auto` REFUSES the add
  with the reply code `reply.plugin-hostd.deadline-over` (*name for the owner*) and the predicted fraction; a person's named
  mode is placed and the reasons carry `deadline-over:<fraction>`. This is the owner's safety and performance split
  applied to the deadline. A serial chain whose critical path alone is over the deadline cannot be fixed by any partition
  and says so; splitting a chain is for the member count and the host's capacity, never for load.
- RAM admission: the budget is the live `MemAvailable` (or the cgroup's limit when lower) at the add, not a stored figure.
  One admission function answers both, so a member is refused once, with one reason.
- A member of unknown cost is measured on add: it is admitted provisionally at the segment's assumed cost
  (`cost-assumed`), the daemon asks the probe for its cost at the running rate and quantum, and when the figure lands the
  rack is decided again. A figure that then fails admission moves the member `own` and says `deadline-over`; nothing is
  refused after the fact.
- What JACK2 already does, so the daemon does not: wake ready clients in parallel, order them by the links, measure the DSP
  load, count xruns. The daemon does not pin a client to a core, does not order the wake-ups and does not re-run the
  schedule per period. It predicts, admits and partitions.

## The verbs

The plan runs in the daemon, so that Zynthian's engine (a Python controller) and OpenMixer's console reach the same answer
without carrying the rules.

- `plan <chain> <instance> ...` applies the plan: the segments become chains and the lone members run alone. The reply
  lists the segments as `i,i,i;i;i,i`. A chain planned again keeps the running workers of segments that did not change.
  A source among the instances is a `sibling` and goes to the plan's pool, not `own`.
- `plan_get <chain>` reads back the last plan and the reason of each member left alone; a `plan_reason` event carries the
  same when a plan changes.
- `plan_clear <chain>` gives every member a worker of its own and forgets the plan.

Each segment's worker is pinned to the least-loaded audio core by the `placement` setting; `plan` and `plan_get` report the
core of each member.

`add ... place=auto` in a rack answers the same plan: its reasons gain `sibling` and, with the deadline slice,
`deadline-over:<fraction>`. `estimate` keeps `cpu_percent` (the serial sum, what a chain would cost) and gains
`makespan_percent`, the predicted makespan on this host's cores; its verdict reads that figure against the deadline.

`grouping` is a setting, `off` or `on`, while the benchmark below decides it. Under `off`, `plan` answers the plan without
applying it, with the reason `grouping-off`. Once it wins, applying the plan is the behaviour and the setting goes.

## The settings that go away

Each is replaced by something the running system knows, and each leaves in the slice that replaces it. A retired setting is
refused at once: no release reads it and warns. A release that ships a configuration naming one does not pass its check.

| setting | replaced by | slice |
|---|---|---|
| `group_cost_max`, `group_rate`, `group_quantum` | the deadline on the live cores, at the running rate and quantum | deadline |
| `ram_budget_mb` | the live `MemAvailable`, or the cgroup limit | deadline |
| `pool_max`, `group_max` | the deadline, the live RAM and the declared chains-per-worker ceiling decide; the chain capacity comes from the host | deadline |
| `grouping` | applying the plan becomes the behaviour once the benchmark shows it wins | siblings |
| `host_class`, `audio_cores` knobs, `placement=none` | the derivation the daemon already makes | siblings |
| `add_timeout_ms` | the measured instantiate time | deadline |

The internal timings (ready and rpc timeouts, backoff, storm, suspect, checkpoint, chain forming, idle, history windows)
become declarations in the contract, not settings. Real policy stays: `pin_mode`, `require_pins`, `ask_unknown`,
`bind_address`, paths and ports. A count of user-facing settings that only shrinks is the ratchet; a new one needs a line
saying why it cannot be derived.

## The slices

1. **Siblings.** The edge from the descriptor, the `sibling` rule, `pool:rack<rack>` under `auto`, the `sibling` word
   declared, `grouping` retired. Proof: unit tests on small graphs (series, parallel, diamond, an instrument then effects),
   a property test over random members with a sabotage arm, and the grouped benchmark on the five instrument rows.
2. **Observe and plan.** hostd listens to the audio server's connect and graph-order callbacks, the history window records
   rate, quantum and server, and the planner answers a diff that is only logged; a plan applies to plugins not yet running.
3. **Apply to new adds.** Several chains per worker, the blast radius and its ceiling, the binary preference weighted by
   measured memory; the console and Zynthian send the rack with each add.
4. **Migration and the event loop.** Make before break with the host crossfade. Proof: a running channel moved between workers
   under load with zero xruns, no gap or step in the capture outside the bounded fade, and the state saved before and after
   identical, on both servers.
5. **The vocabulary.** Per-type costs, homogeneous workers, the pre-warmed spare, outliers.
6. **The deadline.** The makespan, admission, `deadline_max` as a declaration, the live RAM figure, measure-on-add,
   `makespan_percent`, the `deadline-over` words and code, and the retired settings above.

The benchmark models the real thing: eight channels as eight racks, the same instrument on several of them, two FX returns fed
by sends from all eight, and a vocabulary show of 16 to 24 channels of one strip plus one reverb and one delay. Rows print the
server, DSP percent, resident and proportional memory, workers, clients, wake-ups per block and xruns.

The benchmark gate for the first slice: on every instrument row, `plan` is no worse than the better of `chain` and `pool` in
DSP percent, within the benchmark's declared tolerance, expected equal to the pool rows (2.4, 29.2, 4.4, 5.2 and 1.8 %), and
the `fx-gx3` chain and plan rows are unchanged.

## The history record

What each plugin did on this machine, kept per plugin, per binary and per host class: the key is the uri, the SHA-256 of
the first pinned file, and the host class (architecture, core band, clock band). A changed plugin starts a fresh record.

| key | meaning |
|---|---|
| `first`, `last` | the first and last window, UTC seconds |
| `windows_solo`, `windows_grouped` | windows run in a worker of its own, or in a worker of two or more |
| `cpu_p95_solo`, `cpu_max_solo` | percent of one core over a window, windows run alone only |
| `pss_mb_solo` | the worker's proportional memory, MiB, largest window run alone |
| `xrun_windows_solo`, `xrun_windows_grouped` | windows in which JACK counted at least one xrun |
| `crashes_solo`, `crashes_grouped` | worker deaths attributed to the plugin |
| `restarts_grouped` | worker deaths while it was a member and not the culprit |
| `quarantines` | times it was quarantined |
| `last_crash`, `last_crash_grouped` | UTC seconds |

CPU is kept per plugin only for windows run alone: a group's worker time cannot be split among its members honestly. A
window is 60 seconds; a window with the plugin up less than half of it is not counted.

The file is `$XDG_STATE_HOME/plugin-hostd/history` (else `~/.local/state/plugin-hostd/history`), mode 0600, written to a
temporary file and renamed. Only the daemon writes it, from its idle tick and when the supervisor attributes a death. The
planner reads a summary of it: `crashed` when a crash falls within 30 days, `raises-xruns` when, after at least 30 grouped
windows, the share of grouped xrun windows exceeds the share solo by 0.05.

The history is local. It holds URIs, digests and counters: no audio, no path, no user, session or preset name. The daemon
never sends it anywhere, and `history_clear` deletes it.

**Xruns.** JACK reports an xrun to a client, not to a plugin, and the daemon holds no JACK client. The worker does, so it
reports `xruns <count>` on its feedback port, and the daemon counts a window's xruns against every member of that worker. A
group's xrun window is a suspicion of each member, not proof against one: that is why the planner compares a plugin's grouped
share with its own solo share rather than reading an absolute count.

## How qualification uses it

`plugin-qualify adjust --history <file>` writes a second verdict beside the measured one, for the history's host class,
with its reason. The measured verdict never changes.

| move | when | reason |
|---|---|---|
| `in-process` to `isolated` | crashed, or raises xruns grouped, on this class | `history.crashed`, `history.xruns-grouped` |
| `isolated` to `refused` | three or more solo crashes within 30 days | `history.crashed-alone` |
| `isolated` to `in-process` | the verdict was decided by cost alone, six hours run alone with no crash or restart, and the cost under the profile's budget | `history.steady` |

A promotion never lifts a verdict decided by real-time safety, a missing feature, a crash in the prober or an `unknown`:
those are measurements of the plugin, not of this machine. A `refused` verdict is never promoted. The history can only make
the planner more careful than the pin, never less.

## In Zynthian

Zynthian's engine sends `plan` with a strip's members instead of `chain` when the daemon offers it. One plugin that may not
share no longer ungroups the strip, the engine shows the reason of a plugin left alone next to its verdict in the plugin
menu, and a restarted daemon makes the same plan from the same inputs.

## The benchmark that decides the default

The chains-against-processes scenarios of the `omx-bench/1` harness, on a Raspberry Pi 5 and on a desktop, in four modes
with the same plugins: `individual` (one process per plugin), `chain` (the whole strip as one chain), `plan` (through the
planner, with at least one plugin per strip that may not share) and `pool`. Each scenario also runs under a fixed stress
load: busy processes pinned to the host's cores plus a fixed memory touch.

`grouping` turns on by default only when, on both machines, at 8 and 16 plugins and every listed rate and quantum, each row
repeated at least three times:

1. without stress, `plan` has fewer processes than `individual`, and no more memory, CPU or xruns;
2. with stress, `plan` has no more xruns than `individual`, and fewer over the whole matrix;
3. `plan` has no more xruns than `chain` where a chain is possible, and recovers from a killed worker no slower than
   `chain` beyond the measured spread.

If the numbers lose, grouping stays off and the numbers are published anyway.

## Failure modes

- **A member crashes**: the named culprit is quarantined and moved to a worker of its own, the crash enters the history,
  and the next plan leaves it alone (`history-crashed`). A death that names no culprit splits the members; the plan is made
  again after ten minutes of steady running.
- **Xruns in a group**: once the share is over the margin, the next plan leaves the costliest members alone. A plan never
  changes by itself mid-cycle; a move is a make-before-break migration, one at a time, after its cooldown.
- **An unreadable history** is neither read nor saved, and the planner runs on pins and costs alone
  (`history-unavailable`).
- **A worker that does not report xruns** leaves the xrun windows at zero, and nothing is marked `raises-xruns`.
- **A plan the daemon cannot make** leaves the members as they were and answers the refusal's code, with the reason
  `plan-refused:<code>`.
