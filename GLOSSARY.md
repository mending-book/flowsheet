# Flowsheet

Plans Minecraft production, especially modded factories such as Create. It shows which Recipes turn which Items into the products you want, and how much of each Item is needed.

## Language

### Recipes

**Item**:
Anything a Recipe consumes or produces, identified by its Minecraft ID (such as `minecraft:iron_ingot`), not by its display name. Fluids are Items too, counted in millibuckets (mB; 1 bucket = 1000 mB) instead of pieces.
_Avoid_: Material, Component, Resource

**Recipe**:
A rule that turns Ingredients into Outputs using a Machine. A Recipe can have more than one Output. A Recipe that a Flowsheet uses can't be deleted.
_Avoid_: Craft, Crafting recipe (in Minecraft these mean the crafting-table kind only)

**Ingredient**:
An Item, and how much of it, that a Recipe consumes.
_Avoid_: Input (that is a Flowsheet term)

**Output**:
An Item, and how much of it, that a Recipe produces.
_Avoid_: Result, Product

**Chance Output**:
An Output that a Recipe produces only with some probability, given as a percentage above 0 and below 100. It counts at its expected amount, so a 30% Output of 1 counts as 0.3 per Run. Amounts that follow from it, such as a Leftover of 1/3, stay exact in the solver and are shown rounded to two decimal places and marked with ≈ (≈0.33).

**Run**:
One execution of a Recipe: its Ingredients are consumed once and its Outputs are produced once.
_Avoid_: Craft, Batch, Cycle

**Machine**:
What carries out a Recipe, named by the user together with any condition it needs: a Crafting Table, a Furnace, Create's "Mixing (Heated)", and so on.
_Avoid_: Station, Method, Recipe type

**Time per Run**:
How many seconds one Run of a Recipe takes, when it takes a fixed time: a Crafting Table Recipe has none. A Process can have its own in place of its Recipe's, for example for the RPM chosen for that Process.
_Avoid_: Duration, Processing time, Cycle time

**Default Recipe**:
The Recipe pre-selected for an Item that has several Recipes: whichever one the player chose for it most recently, by setting it as default or by picking it in a Flowsheet. Until there is such a choice, or once that Recipe no longer makes the Item, it is the first Recipe that makes the Item.

### Sharing

**Bundle**:
A set of Items, Recipes, and zero or more Flowsheets, kept and shared as one unit. It holds every Item its Recipes use, and keeps an Item no Recipe uses until the player removes it.
_Avoid_: Package, Export, Save file

**Recent Bundles**:
The Bundles a browser has most recently opened or edited, which it keeps so closing a tab doesn't lose work. Each opened Bundle has one entry, which follows its edits. A Bundle with nothing in it has no entry.
_Avoid_: History (the browser's Back list), Saved Bundles

**Preset**:
A versioned Bundle that ships with the app, such as vanilla Minecraft or Create. Other Bundles can be built on top of Presets, and a released Preset version never changes.
_Avoid_: Template, Datapack (a different Minecraft concept)

### Planning

**Flowsheet**:
A production plan: the Processes that make its Targets, and the Streams that carry Items between them. The player can name it; one without a name is called by its place in the Bundle, such as "Flowsheet 2".
_Avoid_: Plan, Blueprint, Schematic (Create's word for a saved build), Tree (a tree is just a Flowsheet in which every Stream feeds only one place)

**Target**:
An Item, and how much of it a Flowsheet is meant to produce, given either as a total or as a rate. A Flowsheet can have several Targets.
_Avoid_: Goal, Product

**Total mode**:
The mode of a Flowsheet whose Targets are totals: whole numbers of Items, made by whole numbers of Runs.

**Rate mode**:
The mode of a Flowsheet whose Targets are rates, so that its Runs, Inputs, and Leftovers are rates too, given per its rate unit.
_Avoid_: Throughput mode, Speed mode

**Rate unit**:
The unit of time a Flowsheet in rate mode gives its rates in: per second, per minute, or per hour. Changing it doesn't change a rate, only how it is written: 30 per minute is 0.5 per second.
_Avoid_: Time unit

**Machine count**:
How many Machines a Process needs in rate mode: its Runs per second times its time per Run in seconds, rounded up. A Process without a time per Run has none.

**Stream**:
A flow of one Item inside a Flowsheet, such as "Iron Ingot 1". Processes put their Outputs into it, and Ingredients and Targets draw from it. Two Streams of the same Item never mix.
Each Stream of an Item has a number, from 1, that never changes. A Stream is named by its Item's display name and that number, even when it is the Item's only Stream. When a new Target or Ingredient needs an Item that already has a Stream, it draws from the Item's first Stream by default; the player can pick another of its Streams or start a new one. The player chooses when adding the Target or expanding the Item into a Process, and can't change it afterwards.
_Avoid_: Line, Pool, Bus, Belt (Create's belts are physical)

**Process**:
One use of a Recipe inside a Flowsheet, added to fill one Stream. It runs as many times as that Stream needs beyond what its other supplies cover. Two Processes can use the same Recipe. If the player edits the Recipe so it no longer makes the Stream's Item, the Process stays, but it is left out of the results and shows the problem until the Recipe makes that Item again. A Process in a Loop that can't balance is left out the same way. A Process left out makes and draws nothing, so its Stream's Item is an Input.
Removing a Process folds its branch back up: every Process that then no longer leads to any Target is removed with it, and what its Stream lacks becomes an Input again. The player confirms first, seeing which other Processes go too.
_Avoid_: Node, Step, Line

**Loop**:
A path in a Flowsheet along which an Item flows back into a Process that helped make it. A Loop that needs at least as much of an Item as it makes can't balance: its Processes are left out, each showing the Loop's Streams in the direction they flow. When nothing draws from such a Loop, it runs 0 times like any other Process instead.
_Avoid_: Cycle, Recycle

**Byproduct**:
An Item a Process produces other than the one whose Stream it was added to fill.
_Avoid_: Side product, Secondary output

**Input**:
An amount of an Item that enters a Flowsheet from outside because no Process fills what a Stream lacks: what the player has to gather or bring.
_Avoid_: Raw material, Feed, Ingredient (that is a Recipe term)

**Leftover**:
An amount of an Item a Flowsheet makes beyond what it uses, for example because Recipes run in whole numbers or because a Byproduct goes unused. Leftovers are counted by Stream, so Stick 1 and Stick 2 each show their own; an unused Byproduct, which is in no Stream, is counted by Item.
_Avoid_: Surplus, Excess, Waste
