---
status: accepted
---

# A Flowsheet keeps the mode it is added with

A Flowsheet is in total mode or in rate mode, and the numbers the player enters mean something different in each: a Target or a Fixed amount of a Stream is a total in one and a rate in the other, and a fixed Process is its Runs in total mode and how much of one of its Outputs it makes per the rate unit in rate mode. Switching modes would have to turn 5 fixed Runs into a rate of some Output, or drop them. So a Flowsheet gets its mode when the player adds it, and keeps it; to plan the same factory both ways, the player adds a second Flowsheet. The first Flowsheet of a Bundle is no exception: the player adds it, choosing its mode, when they start the Bundle. The rate unit can still change: it changes how a rate is written, not the rate.

In rate mode a Process is fixed by the rate of an Output the player picks, such as 120 Oak Planks per minute from a sawmill that makes 6 a Run, rather than by its Runs: that is the number a factory is planned around.

## Considered Options

- **Keep each number when the mode switches, as Targets did** (30 per minute became 30 in total, rounded up). Rejected: a fixed rate of an Output would become as many Runs, which means something else entirely.
- **Keep fixed Stream amounts when the mode switches, and unfix Processes.** Rejected for the same reason in a milder form: the player's choices would quietly change meaning or go.
- **In rate mode, fix a Process by its Machine count.** Tried first, and dropped. It needs a time per Run, so rate mode could only use Recipes with one, and Runs that take no time needed an "instant" time per Run of their own. The Runs also moved whenever the time per Run did. Machine counts went soon after (ADR-0008).
- **Let the first Flowsheet change its mode while it is empty.** Done at first, since a Bundle started on an empty Flowsheet the player hadn't chosen a mode for. Dropped in the redesign (2026-12-02): the toggle only made sense on an empty screen, and starting a Bundle now asks for its first Flowsheet's name, mode, and Targets.
- **In rate mode, fix a Process by its Runs per rate unit.** Rejected: the player thinks in what a Process makes, not in how often it runs.
