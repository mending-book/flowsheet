---
status: accepted
---

# No time per Run or Machine counts, for now

Flowsheet used to take a time per Run for each Recipe, and for a Process in place of its Recipe's, to count in rate mode how many Machines each Process needs (#31; user stories 6, 27 and 28 of #2). Once a Process in rate mode is fixed by the rate of one of its Outputs (ADR-0007), nothing else uses the time per Run, and it doesn't capture what a machine's speed depends on in mods such as Create, where the RPM sets it. So the time per Run and the Machine counts are gone, until a model that fits those machines comes along. A Flowsheet in rate mode shows Runs per rate unit, and any Recipe can be used in it.

URL format version 1 isn't frozen yet (#18), so it drops them in place. A Recipe lists only its Machine, Ingredients and Outputs, and a time per Run after them is ignored. A Process lists its Recipe and its fixed amount, so a Process with its own time per Run in a rate-mode URL from before is refused, as a Process fixed without an Output.

## Considered Options

- **Keep the time per Run only to count Machines.** Rejected by the owner: it was a guess at a model that may not fit, and nothing else needs it.
