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
How many seconds one Run of a Recipe takes. It can be instant, 0 seconds, for Runs that take no time, such as crafting by hand; a Recipe whose time isn't fixed has none. A Process can have its own in place of its Recipe's, for example for the RPM chosen for that Process. A Flowsheet in rate mode only uses Recipes that have one, instant included, so a Recipe it uses can't lose its time per Run.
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
A production plan, made as a graph of Streams and Processes: Processes draw Items from Streams and put Items into Streams, and Targets take Items out of Streams. The player can name it; one without a name is called by its place in the Bundle, such as "Flowsheet 2".
It is in total mode or rate mode, chosen when the player adds it, and keeps that mode. Only the first Flowsheet, which a Bundle starts on, can change its mode, and only while it has no Target and no Process.
_Avoid_: Plan, Blueprint, Schematic (Create's word for a saved build), Tree (a tree is just a Flowsheet in which every Stream feeds only one place)

**Target**:
An Item, and how much of it a Flowsheet is meant to produce, given either as a total or as a rate, taken out of one Stream of that Item. A Flowsheet can have several Targets.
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
How many Machines a Process needs in rate mode: its Runs per second times its time per Run in seconds, rounded up. An instant Process needs 0.

**Fixed amount**:
An amount the player sets in place of the worked-out one: how much a Stream gets from the Processes that put into it, or how many Runs a Process does (in rate mode, its Machine count, so an instant Process has nothing to fix). The rest of the Flowsheet is worked out around it: what is taken out of a fixed Stream beyond its amount is an Input, and what its amount has beyond what is taken out is a Leftover. In total mode its Processes run the fewest whole Runs that make the fixed amount, and what they make beyond it is a Leftover too: with 12 Sticks taken out of Stick 1, fixing it at 10 when a Run makes 4 Sticks gives 3 Runs, 2 Sticks left over, and an Input of 2 Sticks. A fixed Process runs exactly as fixed, so when the Processes of a fixed Stream are fixed too and make less, the Stream gets what they make.
_Avoid_: Locked, Pinned, Override (a Process's own time per Run is a different thing)

**Stream**:
A flow of one Item inside a Flowsheet, such as "Iron Ingot 1". Any number of Processes can put the Item into it and draw the Item from it, and Targets take the Item out of it. Two Streams of the same Item never mix.
Each Stream of an Item has a number, from 1, that never changes. A Stream is named by its Item's display name and that number, even when it is the Item's only Stream. When a Process is added for a Stream, the Output it is added for goes into that Stream and every other Output into a new Stream; each Ingredient draws from its Item's first Stream by default, or from a new Stream when the Item has none. Afterwards the player connects and disconnects Streams and Processes freely, such as making the Wooden Sword Process draw from Stick 2 instead of Stick 1. A Stream nothing connects to any more is gone.
_Avoid_: Line, Pool, Bus, Belt (Create's belts are physical)

**Process**:
One use of a Recipe inside a Flowsheet. It draws each Ingredient from one or more Streams of that Item and puts each Output into a Stream of that Item. Two Processes can use the same Recipe, and several Processes can put the same Item into one Stream. Its Runs are worked out from the Targets through the Streams in between: in A → C, B → C + D, C + D → E, what E needs of D sets the Runs of B, and A covers only the C that B doesn't. Each Run makes every Output, so a Process whose Outputs are all needed runs enough for the one needed most, and the rest is left over. Where the Targets leave several ways to run the Processes, the one that needs the least Input is chosen, counting 1000 mB of a fluid as one; where that ties, the one with the fewest Runs in all; and where that still ties, the Process added first covers the need and the others run 0 times. An Ingredient that draws from several Streams draws from whichever needs the least Input, and on a tie from the Stream it was connected to first. The player can fix a Process's Runs, or a Stream's amount, in place of the worked-out ones (a Fixed amount).
When the player edits its Recipe, the Process follows: a new Ingredient or Output is connected as when the Process was added, and a connection to an Ingredient or Output the Recipe no longer has stays, carrying nothing and shown as invalid, until the Recipe has that Item again or the player removes the connection.
Removing a Process, or a connection, also removes every Process that then no longer leads to any Target, once the player confirms, seeing which go too. A Stream that a remaining Process still puts into stays, and what nothing draws from it is a Leftover: in A → B + C, B → D with Targets C and D, removing the Target D also removes the Process B → D, and B stays as a Leftover.
_Avoid_: Node, Step, Line

**Loop**:
A path in a Flowsheet along which an Item flows back into a Process that helped make it. What a Loop uses beyond what it makes is an Input, like any other shortfall. The amount a Loop needs to start, such as the first sapling of a tree farm, isn't counted.
_Avoid_: Cycle, Recycle

**Input**:
An amount of an Item that enters a Flowsheet from outside because what is put into a Stream falls short of what is taken out of it: what the player has to gather or bring. Everything taken out of a Stream that nothing puts into is Input. A Stream that a Process puts into has Input only for what its Processes don't make: because the player fixed them or the Stream, or because a Loop uses more than it makes. The Streams nearer the Targets are covered first, so such Input goes as far from the Targets as it can: a Flowsheet that makes Iron Ingots from Iron Blocks, which it makes from those Iron Ingots, asks for Iron Blocks, not Iron Ingots.
_Avoid_: Raw material, Feed, Ingredient (that is a Recipe term)

**Leftover**:
An amount of an Item a Flowsheet makes beyond what it uses: because Recipes run in whole numbers, because a Process makes an Output nothing draws, or because the player fixed an amount. Leftovers are counted by Stream, so Stick 1 and Stick 2 each show their own.
_Avoid_: Surplus, Excess, Waste, Byproduct (a Recipe has only Outputs; what a Flowsheet doesn't use of them is a Leftover)
