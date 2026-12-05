# Talkback and test signals

The built-in signal sources live in the **Talkback** module. It is not one of the default
chips — add it from the header's **LAYOUTS** menu to put it on screen, or pop it into its
own window.

## The generators

![Layouts, Talkback](images/talkback-1.png)
*Talkback and the test generators: the oscillator and noise sources, and the talkback path into the buses.*

- An **oscillator** — sine, square, saw or triangle, with a frequency and a level.
- **White noise** and **pink noise**.

Each switches on as a real PipeWire source and gets a **Route to** picker, so you can send
it to any strip: a channel, a monitor, a talkback bus.

Because they are real sources they also appear in the [patchbay](patchbay.md), grouped
under "Talkback / Generators", so you can crosspoint them anywhere you can crosspoint
anything else.

## What to use them for

- **Ringing out a room** — pink noise into the PA, then work the
  [feedback suppression](fbs.md) ring-out mode, or notch by hand.
- **Checking a path** — a sine at a known level tells you immediately whether a wedge,
  a delay tower or a matrix output is actually connected.
- **Lining up a system** — pink noise and a measurement microphone.

Set a sensible level before you route anything. Full-scale pink noise into a PA is a
mistake you make once.

## Talkback

The talkback microphone is an ordinary input. Patch it into an input channel in the
[patchbay](patchbay.md) like any other microphone, then pick that channel as the **Mic route**
in the Talkback module: that channel is now the **talkback channel**. Only inputs are offered.

Who hears it is that channel's own routing: its sends to the monitor mixes, a wedge, the
in-ears, and its MAIN assign. The talk keys choose nothing; they open and close what the
channel already reaches.

### TALK and LATCH

- **TALK** opens talk while it is held and closes it when you let go.
- **LATCH** opens talk and keeps it open until you press it again. Pressing TALK while
  latched and letting go closes it too, so an open talk is always one press from closed.

While talk is closed the talkback channel is silent after its fader: at MAIN and in every
send, the pre-fader sends included, so a wedge on a PRE send does not hear the mic either.
Its PFL still works, so you can check the microphone in your ears without talking. The
channel's own MUTE is untouched: a channel you muted stays muted when talk opens.

While talk is open, a lit **TALK** shows in the header of every screen, so a latch left
open is never hidden.

A held TALK can never leave the microphone open on its own. If the tablet holding it goes
away, its connection drops, or it says nothing for 30 seconds, talk closes. A latched talk
has no time limit: it is your explicit choice and stays until it is pressed again.

Choosing a different talkback channel closes talk. Press again to talk on the new one.

On the X-Touch, **OPTION** is TALK (held) and **SHIFT + OPTION** latches; OPTION is lit
while talk is open.

### The dims

While talk is open the monitor output drops by the talkback monitor dim, −20 dB, so you
hear yourself over the mix. With the monitor's own DIM also on, the larger of the two cuts
applies; they never add up. MAIN can be dimmed too, by the talkback MAIN dim, which is off
(0 dB) unless a rig needs it, for example a talkback mic in front of the PA. Both dims take
whole dB from −40 to 0 and are kept with the session.

### MAIN

TALK never changes an assign. The talkback channel reaches the house only when it is
assigned to MAIN, and then a **MAIN** chip shows beside the keys.

## Do not leave it running

A generator is a real source and it stays on until switched off. It is worth a glance at
the Talkback chip before doors.
