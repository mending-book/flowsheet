# Flowsheet

Plans Minecraft production, especially modded factories such as Create. It shows which Recipes turn which Items into the products you want, and how much of each Item is needed.

## Language

### Recipes

**Item**:
Anything a Recipe consumes or produces. Its ID tells it apart from every other Item in the Bundle: the Minecraft ID when the player knows it (such as `minecraft:iron_ingot`), or any other text, such as one made from its name (`raw_iron`). Its display name is how people know it, and two Items may share one. Fluids are Items too, counted in millibuckets (mB; 1 bucket = 1000 mB) instead of pieces. Deleting an Item, after one warning, also deletes what uses it: every Recipe that makes or uses it, and its Targets in every Flowsheet, as deleting those Recipes and removing those Targets do. An Item in a Tag only leaves the Tag: the Recipes that use the Tag stay.
_Avoid_: Material, Component, Resource

**Tag**:
A named set of Items that can stand in for each other as an Ingredient, such as Planks for Oak Planks, Spruce Planks, and every other kind. Like an Item, it has an ID that tells it apart, such as `#minecraft:planks`, a display name, and a unit, and the player makes and edits Tags as they do Items. It stays when no Item is left in it. An Item can be in any number of Tags: Stripped Oak Log is in Logs, in Oak Logs, and in Stripped Logs. Only an Ingredient can be a Tag: an Output, a Stream, and a Target are always of one Item. Deleting a Tag, after one warning, also deletes every Recipe that uses it, but none of its Items.
_Avoid_: Group, Category

**Recipe**:
A rule that turns Ingredients into Outputs using a Machine. A Recipe has at least one Output and can have more. It can have no Ingredients, such as a cobblestone generator. Deleting a Recipe, after one warning, also removes its Processes from every Flowsheet, as removing them there does.
_Avoid_: Craft, Crafting recipe (in Minecraft these mean the crafting-table kind only)

**Ingredient**:
An Item or a Tag, and how much of it, that a Recipe consumes. Any of a Tag's Items will do, mixed as well: 2 Planks can be 1 Oak Planks and 1 Spruce Planks.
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

**Default Recipe**:
The Recipe pre-selected for an Item that has several Recipes: whichever one the player chose for it most recently, by setting it as default or by picking it in a Flowsheet. Until there is such a choice, or once that Recipe no longer makes the Item, it is the first Recipe that makes the Item.

### Sharing

**Bundle**:
A set of Items, Recipes, and zero or more Flowsheets, kept and shared as one unit. The player can name it and rename it. It holds every Item its Recipes use, and keeps an Item no Recipe uses until the player removes it.
_Avoid_: Package, Export, Save file

**Recent Bundles**:
The Bundles a browser has most recently opened or edited, which it keeps so closing a tab doesn't lose work. Each opened Bundle has one entry, which follows its edits. A Bundle with nothing in it has no entry, but one with only an empty Flowsheet, such as a Bundle the player has just started, has one.
_Avoid_: History (the browser's Back list), Saved Bundles

**Preset**:
A set of Items, Tags, and Recipes kept outside the app, such as vanilla Minecraft's or Create's, for new Bundles to start from. When the player starts a Bundle from one or more Presets, the app fetches each from its URL and copies everything in them into the new Bundle. What several of them have becomes one: Items with the same ID, Tags with the same ID, which then have the Items of both, and Recipes that are exactly alike. Where they differ in anything else, such as an Item's display name, the Preset given first wins. From then on the Bundle and its Presets have nothing to do with each other: what was copied is the player's to edit and delete like anything they added, and a later change to a Preset doesn't reach the Bundle. Any Bundle can be saved as a Preset, which leaves out its Flowsheets.
_Avoid_: Template, Datapack (a different Minecraft concept)

### Planning

**Flowsheet**:
A production plan, made as a graph of Streams and Processes: Processes draw Items from Streams and put Items into Streams. A Target is one of its Streams: one the player wants. Inputs and Leftovers are not nodes of that graph: each is an amount of an Item that enters or leaves the Flowsheet, an Input at an Ingredient or a Stream, a Leftover at an Output or a Stream. The player can name it; one without a name is called by its place in the Bundle, such as "Flowsheet 2".
It is in total mode or rate mode, chosen when the player adds it, and keeps that mode. The first Flowsheet of a Bundle is no different: the player adds it, choosing its mode, when they start the Bundle.
_Avoid_: Plan, Blueprint, Schematic (Create's word for a saved build), Tree (a tree is just a Flowsheet in which every Stream feeds only one place)

**Target**:
A Stream the player wants, and how much of its Item the Flowsheet is meant to produce into it for the player to take out, given either as a total or as a rate. It is a node of the graph like any other Stream: Processes put into it, and others can draw from it too. Being wanted is what sets it apart, not having an amount: a Fixed amount can sit on any Stream. Adding a Target adds a new Stream for it; it never makes an existing Stream wanted. A Flowsheet can have several Targets. A Target is met when the Flowsheet makes all of it, so its Stream gathers no Input: one nothing makes yet isn't, and neither is one its Processes are fixed to make only part of.
_Avoid_: Goal, Product

**Total mode**:
The mode of a Flowsheet whose Targets are totals: whole numbers of Items, made by whole numbers of Runs.

**Rate mode**:
The mode of a Flowsheet whose Targets are rates, so that its Runs, Inputs, and Leftovers are rates too, given per its rate unit.
_Avoid_: Throughput mode, Speed mode

**Rate unit**:
The unit of time a Flowsheet in rate mode gives its rates in: per second, per minute, or per hour. Changing it doesn't change a rate, only how it is written: 30 per minute is 0.5 per second.
_Avoid_: Time unit

**Fixed amount**:
An amount the player sets in place of the worked-out one: how much a Stream gets from the Processes that put into it, or how many Runs a Process does (in rate mode, how much of one of its Outputs it makes per the rate unit: 24 Sticks per minute from 2 Planks → 4 Sticks is 6 Runs per minute). The rest of the Flowsheet is worked out around it: what is taken out of a fixed Stream beyond its amount is an Input, and what its amount has beyond what is taken out is a Leftover. In total mode its Processes run the fewest whole Runs that make the fixed amount, and what they make beyond it is a Leftover too: with 12 Sticks taken out of a Stream of Sticks, fixing it at 10 when a Run makes 4 Sticks gives 3 Runs, 2 Sticks left over, and an Input of 2 Sticks. A fixed Process runs exactly as fixed, so when the Processes of a fixed Stream are fixed too and make less, the Stream gets what they make.
_Avoid_: Locked, Pinned, Override

**Stream**:
A flow of one Item inside a Flowsheet, such as the Iron Ingots a row of furnaces puts out. Any number of Processes can put the Item into it and draw the Item from it. A Target is a Stream too. Two Streams of the same Item never mix.
Each Stream of an Item has a number, from 1, that never changes, so the app can tell Streams of the same Item apart. The player doesn't see it: a Stream shows only its Item's display name, and two Streams of the same Item are told apart by where they sit in the graph. When a Process is added for a Stream, the Output it is added for goes into that Stream and every other Output into none, so it is left over; each Ingredient draws from its Item's first Stream by default, or is gathered when the Item has none. An Ingredient that is a Tag does the same with the first Stream of any of its Items. Making an Ingredient that is gathered adds a Process whose Output goes into a new Stream that only that Ingredient draws from; for a Tag, the player first picks which of its Items to make. Afterwards the player connects and disconnects Streams and Processes freely, such as making the Wooden Sword Process draw its Sticks from a second Stream of Sticks instead of the first. Connecting a Process's Output straight to another Process's Ingredient of that Item, or of a Tag that has it, connects them through a Stream: the one that Output goes into, or a new one when it goes into none. Streams and Processes are separate: removing a Process leaves its Streams, and a Stream goes only when nothing connects to it any more and it isn't a Target.
_Avoid_: Line, Pool, Bus, Belt (Create's belts are physical)

**Process**:
One use of a Recipe inside a Flowsheet. It draws each Ingredient from one or more Streams of that Item, or of any of the Items of a Tag, or gathers it when it draws from none, and puts each Output into a Stream of that Item, or leaves all of it over when it puts it into none. Two Processes can use the same Recipe, and several Processes can put the same Item into one Stream. Its Runs are worked out from the Targets through the Streams in between: in A → C, B → C + D, C + D → E, what E needs of D sets the Runs of B, and A covers only the C that B doesn't. Each Run makes every Output, so a Process whose Outputs are all needed runs enough for the one needed most, and the rest is left over. Where the Targets leave several ways to run the Processes, the one that needs the least Input is chosen, counting 1000 mB of a fluid as one; where that ties, the one with the fewest Runs in all; and where that still ties, the Process added first covers the need and the others run 0 times. An Ingredient that draws from several Streams draws from whichever needs the least Input, and on a tie from the Stream it was connected to first. The player can fix a Process's Runs, or a Stream's amount, in place of the worked-out ones (a Fixed amount).
When the player edits its Recipe, the Process follows: a new Ingredient or Output is connected as when the Process was added, and a connection to an Ingredient or Output the Recipe no longer has stays, carrying nothing and shown as invalid, until the Recipe has that Item again, the player removes the connection, or the Item is deleted. A connection to a Tag from a Stream whose Item has left the Tag stays in the same way.
A change that leaves a Process no longer leading to any Target removes that Process too, without asking: removing a Process, a Target, or a connection, or moving an Output into another Stream. A Stream stays while anything still connects to it, and what nothing draws from it is a Leftover: in A → B + C, B → D with Targets C and D, removing the Target D also removes the Process B → D, and B stays as a Leftover.
_Avoid_: Node, Step, Line

**Loop**:
A path in a Flowsheet along which an Item flows back into a Process that helped make it. What a Loop uses beyond what it makes is an Input, like any other shortfall. The amount a Loop needs to start, such as the first sapling of a tree farm, isn't counted.
_Avoid_: Cycle, Recycle

**Input**:
An amount of an Item that enters a Flowsheet from outside: what the player has to gather or bring. It is not a node of the graph. An Ingredient that draws from no Stream is gathered, all of it; one that is a Tag is an Input of that Tag, such as 2 Planks, and not of one of its Items. A Stream gathers what is taken out of it beyond what is put into it: everything, when nothing puts into it, such as a Target nothing makes yet or a Stream whose Process was removed. A Stream that a Process puts into has Input only for what its Processes don't make: because the player fixed them or the Stream, or because a Loop uses more than it makes. The Streams nearer the Targets are covered first, so such Input goes as far from the Targets as it can: a Flowsheet that makes Iron Ingots from Iron Blocks, which it makes from those Iron Ingots, asks for Iron Blocks, not Iron Ingots.
_Avoid_: Raw material, Feed, Ingredient (that is a Recipe term)

**Leftover**:
An amount of an Item a Flowsheet makes beyond what it uses: because Recipes run in whole numbers, because a Process makes an Output nothing draws, or because the player fixed an amount. An Output that goes into no Stream is left over, all of it. Leftovers are counted by Stream and by such Output, so two Streams of Sticks each show their own.
_Avoid_: Surplus, Excess, Waste, Byproduct (a Recipe has only Outputs; what a Flowsheet doesn't use of them is a Leftover)
