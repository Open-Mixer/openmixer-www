# Troubleshooting

One symptom per page. Find what you are hearing (or not hearing) and start there.

## No sound

- **[The main output is silent](silent-main.md)** — channels meter, the main meter
  moves, nothing comes out.
- **[The web UI cannot reach the server](web-ui-cannot-reach-server.md)** — the surface
  loads but says *Demo (offline)*, or nothing you touch has any effect.

## Bad sound

- **[Granulated or stuttery box audio](granulated-audio.md)** — a stagebox that
  establishes cleanly but sounds broken.
- **[Xruns and driver election](xrun-driver-election.md)** — clicks and dropouts,
  especially on a rig with an idle audio interface.
- **[The clock-master card left its pro-audio profile](clock-master-profile.md)** — ports
  missing after a desktop sound-settings profile switch.

## Missing things

- **[The stagebox is not establishing](box-not-establishing.md)** — no `reac-capture`,
  no box in the patchbay.
- **[The plugin catalog is empty](plugin-catalog-empty.md)** — the picker offers
  nothing.

## Bad state

- **[A poisoned autosave session](poisoned-autosave.md)** — the console comes back
  broken after every restart, and a fresh boot does not fix it.

## Before anything else

Three questions answer a surprising share of problems:

```sh
systemctl --user status openmixer-server reac-pw   # is it running?
pw-metadata -n settings | grep clock                      # what rate is the graph at?
ip -br link                                               # is the REAC NIC up, without an address?
```

And in the surface: the connection indicator in the header, and the **telemetry** panel's
xrun counter and sample rate.

See [logs](../admin/logs.md) for collecting a full diagnostic snapshot.
