---
status: accepted
---

# An Ingredient with no Stream is gathered, Streams outlive their Processes, and a Target is a Stream

ADR-0006 counts Input only at Streams, so every Ingredient had to draw from some Stream. When the player removed an Ingredient's last connection in the graph, the app had to give it a new Stream to gather into. That left a Stream node nobody asked for, which the player then had to work around to connect the Ingredient anywhere else.

So Input is no longer a node of the graph. An Ingredient that draws from no Stream is gathered, all of it, and the graph shows that next to the Ingredient. Connecting it to a Stream ends that. A Stream still gathers what is taken out of it beyond what is put into it, as in ADR-0006. That covers a Stream nothing puts into, and one whose Processes are fixed or in a Loop that uses more than it makes. When an Item has no Stream yet, a new Process's Ingredient is gathered rather than given a new Stream. Making a gathered Ingredient adds a Process whose Output goes into a new Stream that only that Ingredient draws from.

Streams and Processes are separate nodes. Removing a Process leaves its Streams, and what they then lack is gathered into them. A Stream goes only when nothing connects to it any more and it isn't a Target.

A Target is a Stream the player wants, with the amount they want out of it. It is no longer a separate amount taken out of a Stream, so Processes put into it directly, and other Processes may draw from it too. What makes it a Target is that the player wants it, not that it has an amount: a Fixed amount can sit on any Stream.

## Considered Options

- **Keep Input only at Streams (ADR-0006 as it was).** Rejected for the reason above.
- **A Stream goes when nothing puts into it any more.** Rejected. That would tie a Stream to the Processes that fill it, and they are separate nodes.
- **Keep Targets as amounts taken out of a Stream, drawn as their own boxes.** Rejected. A Target is the Stream the player wants, so a separate box with one edge into it only made the graph longer.

## Consequences

- The solver adds the Input of each gathered Ingredient to its Process's needs, next to the per-Stream Input it already has.
- A Flowsheet may now hold an Ingredient with no draw. `connectUnconnected` must stop giving such an Ingredient a new Stream.
- Targets keep their stored shape (an Item, a Stream number, and an amount), so URLs don't change. A Stream with a Target never goes away by itself.
