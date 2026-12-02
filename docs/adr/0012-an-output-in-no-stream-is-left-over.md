---
status: accepted
---

# An Output that goes into no Stream is left over

Until now every Output of a Process went into a Stream. Adding a Process put each Output other than the one it was added for into a new Stream. An Output's line couldn't be removed, only moved, and the URL decoder refused a Flowsheet with an Output in no Stream. That made a new Stream node for every byproduct, even one nothing would ever use.

ADR-0010 lets an Ingredient draw from no Stream: it is gathered, all of it. An Output now gets the same freedom in the other direction. An Output that goes into no Stream is left over, all of it, and the graph shows that next to the Output. Putting it into a Stream ends that. Adding a Process puts the Output it was added for into a Stream and leaves every other Output in none. The player can remove an Output's line like any other.

Removing a line still removes every Process that then leads to no Target, without asking (GLOSSARY, Process). So taking the line off the only Output of a Process removes that Process.

## Considered Options

- **Keep every Output in a Stream.** Rejected. It filled the graph with byproduct Streams and made "left over" depend on a Stream nobody draws from.
- **Give a removed Output line's Output a new Stream of its own.** Rejected for the reason ADR-0010 rejected it for Ingredients: a node nobody asked for.

## Consequences

- The solver counts the whole of an Output in no Stream as a Leftover at that Output, next to the Leftovers it already counts per Stream.
- `connectUnconnected` no longer connects Outputs. Editing a Process's Recipe leaves a new Output in no Stream.
- The v1 URL decoder accepts a Process with an Output in no Stream. It used to reject one. Old URLs still open (ADR-0004). Once a URL holds such an Output, the rule can't come back without breaking that URL.
