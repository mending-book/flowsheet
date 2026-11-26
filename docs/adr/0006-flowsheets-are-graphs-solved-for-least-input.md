---
status: accepted
---

# A Flowsheet is a graph of Streams and Processes, solved for the least Input

A Flowsheet is stored as the graph the player builds: Streams and Processes are nodes, each connection between a Stream and a Process is an edge, and Targets are amounts taken out of Streams. Any number of Processes can put an Item into a Stream or draw it from one, and the player changes a Flowsheet by adding and removing connections. Runs, Inputs and Leftovers aren't stored; they are worked out from the graph.

With several Processes on one Stream, the Streams' balances no longer decide the Runs: two Processes that put into one Stream can share what it needs in many ways. Processes cover what they can: a Stream that a Process puts into gets Input only for what its Processes don't make, because they or the Stream are fixed or because a Loop uses more than it makes. Otherwise the answer with the least Input would often gather a Process's product and never run it, such as 1 Iron Ingot in place of 9 Iron Nuggets. Where a Loop leaves open which of its Streams gets that Input, the Streams nearer the Targets are covered first, so the Input goes as far from the Targets as it can: a Flowsheet that makes Iron Ingots through 9 Iron Ingots → 1 Iron Block → 9 Iron Ingots asks for Iron Blocks, not for the Iron Ingots it makes. Of the Runs that do this, Flowsheet picks the ones that need the least Input, counting 1000 mB of a fluid as one; then the fewest Runs in all, which settles how often a Loop that makes only what it uses runs (not at all); then the Process added first covers the need. The player can fix how much goes into a Stream, or a Process's Runs (in rate mode, the rate of one of its Outputs, ADR-0007), and the rest is worked out around it. A fixed Stream gets exactly its amount from its Processes, before anything else is weighed: what they make beyond it, as whole Runs may in total mode, is a Leftover, and what is taken out beyond it is an Input. A fixed Process runs exactly as fixed, so when the Processes of a fixed Stream are fixed too and make less, the Stream gets what they make. A Loop that uses more than it makes is no longer an error: what it lacks is an Input. Start-up amounts, such as the first sapling of a tree farm, stay out of scope.

In total mode Runs are whole numbers, so the least-Input choice is made among whole-number Runs. Rounding a fractional answer only at the end would show Inputs that aren't needed.

This replaces ADR-0003. URL format version 1 isn't frozen yet (#18), so it changes to this shape in place instead of becoming version 2.

## Considered Options

- **Each Process holds the one Stream it fills, plus the Stream numbers its Ingredients and Byproducts use** (the model before this ADR). Each Stream's balance then decides its one Process's Runs, so solving the balances is enough. But Streams existed only as numbers inside other records, a Stream could have only one Process, and changing a connection meant removing a Process and adding it again.
- **The player splits a Stream between its Processes by ratio.** Rejected. Fixing one Process's Runs, or in rate mode the rate of one of its Outputs, matches how factories are planned, and uses the same rule as fixing a Stream.
- **Pick the fewest Leftovers instead of the least Input.** Rejected. What the player has to gather is the real cost; Leftovers can be stored or thrown away.
