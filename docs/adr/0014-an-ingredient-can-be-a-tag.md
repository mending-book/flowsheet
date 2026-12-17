---
status: accepted
---

# An Ingredient can be a Tag

Many Minecraft Recipes accept any of several Items, and accept them mixed: Sticks can be made from 1 Oak Planks and 1 Spruce Planks. Of the Recipes we would put in Presets, 131 of vanilla Minecraft 1.21.1's and about 550 of Create 6.0.11's do. So an Ingredient is now an Item or a Tag: a named set of Items in the Bundle, as in Minecraft itself. A Process can draw a Tag from Streams of any of its Items, several at once, and draws as it already does when an Ingredient has several Streams. A Tag that draws from no Stream is gathered as the Tag. An Output, a Stream, and a Target are still of one Item.

## Considered Options

- **Let the Preset pick one Item, such as Oak Planks.** Rejected. A player who uses Spruce would have to edit every such Recipe.
- **One Recipe per Item.** Rejected. It can't mix Items, and a Recipe with several such Ingredients would need one copy per combination.
- **List the Items in each Ingredient, with no Tag.** Rejected. 52 Recipes take any Planks, so a mod's new Planks would have to be added to each.

## Consequences

- URL format version 1 can't hold a Tag, so Bundles need a new format version (ADR-0015).
- A connection is now told apart by its Process and its Stream's Item. One Stream could fit two Ingredients of the same Process, an Item and a Tag that has it, so a connection must also say which Ingredient it is for. None of the Recipes measured above has such a pair, but a player can write one.
