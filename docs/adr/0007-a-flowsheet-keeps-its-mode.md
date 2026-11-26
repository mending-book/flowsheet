---
status: accepted
---

# A Flowsheet keeps the mode it is added with, and rate mode needs a time per Run

A Flowsheet is in total mode or in rate mode, and the numbers the player enters mean something different in each: a Target or a Fixed amount of a Stream is a total in one and a rate in the other, and a fixed Process is its Runs in total mode and its Machine count in rate mode. Switching modes would have to turn 5 fixed Runs into Machines, or drop them. So a Flowsheet gets its mode when the player adds it, and keeps it; to plan the same factory both ways, the player adds a second Flowsheet. The first Flowsheet, which a Bundle starts on before the player adds one, can still change its mode while it has no Target and no Process, since nothing in it depends on the mode yet. The rate unit can still change: it changes how a rate is written, not the rate.

In rate mode, a Process is fixed by its Machine count, which needs a time per Run. So a Flowsheet in rate mode only uses Recipes that have one. A time per Run can be instant, 0 seconds, for Runs that take no time, such as crafting by hand: an instant Process needs 0 Machines, and has nothing to fix. A Recipe that a Flowsheet in rate mode uses can't lose its time per Run, just as a Recipe a Flowsheet uses can't be deleted. URL format version 1 isn't frozen yet (#18), so a URL with a rate-mode Process whose Recipe has no time per Run is refused.

## Considered Options

- **Keep each number when the mode switches, as Targets did** (30 per minute became 30 in total, rounded up). Rejected: a fixed Machine count would become as many Runs, which means something else entirely.
- **Keep fixed Stream amounts when the mode switches, and unfix Processes.** Rejected for the same reason in a milder form: the player's choices would quietly change meaning or go.
- **In rate mode, fix a Process without a time per Run by its Runs per rate unit.** Rejected: fixing a Process means fixing how many Machines run it, and a Process with no time has no Machine count. Instant Processes run as fast as needed, so the player fixes the Stream they fill instead.
