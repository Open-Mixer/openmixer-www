# The clock-master card left its pro-audio profile

## Symptom

The desk was working. Someone opened the desktop's sound settings and picked a different
profile for the audio interface, or the desktop picked one for it at login. Some of the
interface's inputs and outputs are missing from the patchbay, MAIN or the cue output moved to
another pair of ports, and the warnings carry **"… is not in the pro-audio profile"** on the
clock.

## What is going on

The interface the console uses as its clock master needs its **pro-audio** profile: that is
the profile that publishes every one of its ports. A desktop sound panel offers stereo profiles
instead (analogue stereo output plus input, for example), and switching to one of them replaces
the card's ports with just two. The links on the old ports go with them.

## What the console does about it

- **At boot**, the console writes the clock master's profile into its own WirePlumber rules, so
  WirePlumber selects **pro-audio** for that card when it starts, whatever profile a desktop
  panel saved for it last time. Only the declared clock master is held this way; every other
  card keeps the profile you chose for it.
- **While it runs**, the console checks the clock master's profile every time it recomputes the
  clock, asks the card for **pro-audio** when it finds anything else, and keeps the warning up
  until the card reads back **pro-audio**.
- **MAIN and cue** heal onto the card's new ports while the profile is wrong, and return to the
  ports you routed them to once the card is back in **pro-audio**.

## What to do

1. Read the warning: it names the card and the profile it is in.
2. Wait a moment. In most cases the console has already asked for **pro-audio** and the warning
   clears by itself.
3. If it does not clear, open **Setup → Clock**. Under the clock reference, the card's line says
   which profile it is in, and the **Hold … in pro-audio** switch keeps the console asking for
   **pro-audio** on that card. Or set the card back yourself, in the desktop's sound settings or
   with `pactl set-card-profile <card> pro-audio`, and leave the desktop panel alone during a
   show. Switching a profile replaces the card's ports, so do it in a quiet moment.

![Setup, Clock: the clock master's profile and the pro-audio hold](../manual/images/clock-master-profile-1.png)
*Setup → Clock: the clock reference, the line that says the clock master is in pro-audio, and the hold switch beside it.*

4. Check MAIN in the patchbay once the warning clears; see
   [the main output is silent](silent-main.md) if it is not back on its ports.

## Related

- [Clocking and sample rate](../hardware/clocking-and-sample-rate.md) — how the clock master is
  chosen.
- [Xruns and driver election](xrun-driver-election.md) — the other way a card can take the clock
  away.
