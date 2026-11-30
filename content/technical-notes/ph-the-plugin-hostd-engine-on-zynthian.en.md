---
title: "PH: plugin-hostd as a Zynthian engine, for users and admins"
summary: PH is an optional Zynthian engine that runs LV2 and CLAP plugins in worker processes of one plugin-hostd daemon, keeps a crash inside one worker, can run a whole chain in one worker and builds its menus from what was measured on the device. This note is the chapter's map; each part has its page in the Zynthian fork.
measured: Raspberry Pi 5 (4 GB) with Zynthian and an Mbox 2, 29 November 2026; plugin-hostd 0.22.4, omx-clap-host 0.36.0, omx-plugins 0.22.5, mod-host 0.10.6, jalv 1.6.9.
topic: zynthian
order: 50
---

## What PH is

Zynthian runs LV2 effects with jalv, one process per plugin, or with MOD-UI's mod-host, every plugin in one process.
PH is a third way: one plugin-hostd daemon, speaking mod-host's protocol, runs plugins in workers. A worker is one
process and one JACK client; it runs one plugin, a whole serial run of a chain, or several plugins pooled. A worker that
crashes is restarted with its plugins' values while the rest plays on. LV2 and CLAP plugins share chains. jalv stays
Zynthian's default; PH is one setting, `ZYNTHIAN_PLUGIN_ENGINE=plugin-hostd`
([what PH is](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/what-is-ph.md), [install](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/install.md)).

## Using it

- [A first rack](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/first-rack.md): add a PH plugin, play, save.
- [The guitar rack, step by step](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/guitar-rack.md): gate, amp, cabinet, EQ, delay and reverb as one rack.
- [Workers and pools](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/workers-and-pools.md): where each plugin runs, and why (processor options, Grouping).
- [Choosing plugins](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/choosing-plugins.md): suitable, isolated, unsuitable; the stars and the gears in the menus.
- [Presets and snapshots](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/presets-and-snapshots.md): Factory and User banks, Compare A to D, converting old snapshots.
- [Panels on the touch screen](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/panels.md): curves, meters, bar groups, touch, the spectrum, the looks.
- [Latency and the warm-up](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/latency.md), [troubleshooting and crash recovery](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/troubleshooting.md), [FAQ](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/faq.md).

## The guitar rack, measured

Seven LV2 guitar plugins with every stomp on, on a Raspberry Pi 5, JACK on an Mbox 2 at 48000 Hz and 128 frames, three
repeats:

| Host | DSP load % | xruns | processes | memory (PSS) MB |
|---|---|---|---|---|
| PH, the chain in one worker | 11.38 | 0 | 2 | 45.7 |
| PH, pooled | 12.86 | 0 | 2 | 46.0 |
| PH, a worker per plugin | 13.49 | 0 | 8 | 118.7 |
| mod-host | 12.51 | 0 | 1 | 63.2 |
| jalv | 13.08 | 6 | 7 | 193.5 |

The method and the earlier runs: [benchmarks](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/benchmarks.md) and the note
[plugin-hostd on a Raspberry Pi 5](/technical-notes/plugin-hostd-on-a-raspberry-pi-5).

## Where it stands

The engine and its screens are prepared for Zynthian as a series of pull requests, all opt-in. Curves for omx-plugins
0.22.5 wait for the next omx-clap and plugin-qualify releases; until then a curve frame is empty. The meter law comes
from omx-dsp's meter view library, `libomxdsp-view0`.
