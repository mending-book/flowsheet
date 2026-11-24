---
status: accepted
---

# Flowsheets may contain Loops, so amounts are solved as balance equations

Factory designs need Loops, where an Item flows back into a Process that helped make it, such as a tree farm that replants its own saplings. With a Loop, amounts can't be found by walking from the Targets toward the Inputs and multiplying. So Flowsheet writes one balance for every Stream (put in = drawn out + Leftover) and solves them all together at steady state. Start-up amounts, such as the first sapling a farm needs, are out of scope.

## Considered Options

- **Forbid Loops and walk the Flowsheet from the Targets down.** Simpler to build and to explain, but it cannot express designs the user needs.
