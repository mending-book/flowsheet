---
status: accepted
---

# An Item has an ID for the app and a name for people, and the ID can be any text

The app tells Items apart by their ID. People tell them apart by their display name, so the two are shown together, as JEI does: "Oak Planks (minecraft:oak_planks)". The player picks an Item by typing either its name or its ID. Until now an ID had to be a Minecraft ID (`namespace:path`), and the Recipe editor asked for one. Most players don't know an Item's Minecraft ID, so the ID no longer has a format. It is the Minecraft ID when the player knows it. Otherwise it is any text, and a new Item gets one made from its name (Raw Iron → `raw_iron`) unless the player types one. Within a Bundle an ID can't be empty and no two Items can share one. Names may repeat, such as two mods that each have a Copper Ingot.

## Considered Options

- **Tell Items apart by name only, with no ID.** Rejected. A name is for people. It can repeat across mods and changes when the player renames an Item, so the app needs a separate ID.
- **Keep requiring a Minecraft ID.** Rejected. Players would have to look up an ID before they could write any Recipe.

## Consequences

- The v1 URL decoder accepts any non-empty ID, not only `namespace:path`. Old URLs still open (ADR-0004). Once a URL holds a free-form ID, a format rule can't come back without breaking that URL.
- A made-up ID such as `raw_iron` won't match the `minecraft:raw_iron` of a Preset. The player can change an Item's ID to its Minecraft ID at any time.
